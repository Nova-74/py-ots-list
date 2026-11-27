// Adapted from Rare UI's Gooey Nav. © 2026 Swami Malode. See THIRD_PARTY_RARE_UI.txt.
import { LazyMotion, domAnimation, m, useReducedMotion, useSpring, useTransform } from "motion/react"
import { useEffect, useId, type ReactNode } from "react"
import { NavLink, useLocation } from "react-router-dom"

const spring = { type: "spring", stiffness: 200, damping: 28, mass: 1 } as const
const separation = 14
const corner = 9
const neckHeight = 100
const breakPoint = 0.22

type NavItem = { label: string; href: string }

export function neckPath(gap: number) {
  const waist = neckHeight * (1 - gap / (separation * breakPoint))
  if (gap <= 0 || waist <= 0) return ""
  const start = separation - gap
  const middle = start + gap / 2
  return `M${start} 0 Q${middle} ${neckHeight - waist} ${separation} 0 L${separation} ${neckHeight} Q${middle} ${waist} ${start} ${neckHeight} Z`
}

function Segment({ first, splitBefore, splitAfter, selected, previousSelected, reduced, children }: {
  first: boolean; splitBefore: boolean; splitAfter: boolean
  selected: boolean; previousSelected: boolean; reduced: boolean; children: ReactNode
}) {
  const gap = first ? 0 : splitBefore ? separation : -1
  const marginLeft = useSpring(gap, spring)
  const path = useTransform(marginLeft, neckPath)
  const gradient = useId()

  useEffect(() => {
    if (reduced) marginLeft.jump(gap)
    else marginLeft.set(gap)
  }, [gap, marginLeft, reduced])

  return <m.li className="gooey-segment" data-slot="gooey-nav-segment" data-selected={selected}
    style={{ marginLeft }} initial={false}
    animate={{
      borderTopLeftRadius: splitBefore ? corner : 0,
      borderBottomLeftRadius: splitBefore ? corner : 0,
      borderTopRightRadius: splitAfter ? corner : 0,
      borderBottomRightRadius: splitAfter ? corner : 0,
    }}
    transition={reduced ? { duration: 0 } : spring}>
    {!first && <svg className="gooey-neck" aria-hidden="true" focusable="false" width={separation}
      viewBox={`0 0 ${separation} ${neckHeight}`} preserveAspectRatio="none">
      <defs><linearGradient id={gradient}>
        <stop offset="0" stopColor={previousSelected ? "var(--primary)" : "var(--muted)"} />
        <stop offset="1" stopColor={selected ? "var(--primary)" : "var(--muted)"} />
      </linearGradient></defs>
      <m.path d={path} fill={`url(#${gradient})`} />
    </svg>}
    {children}
  </m.li>
}

export function GooeyNav({ label, items }: { label: string; items: readonly [NavItem, ...NavItem[]] }) {
  const { pathname } = useLocation()
  const active = Math.max(0, items.findIndex(({ href }) => href === pathname))
  const reduced = Boolean(useReducedMotion())

  return <nav aria-label={label} className="navigation" data-slot="gooey-nav">
    <LazyMotion features={domAnimation} strict>
      <ul>
        {items.map(({ href, label: text }, index) => {
          const selected = active === index
          const previousSelected = active === index - 1
          return <Segment key={href} first={index === 0} selected={selected} previousSelected={previousSelected}
            splitBefore={index === 0 || selected || previousSelected}
            splitAfter={index === items.length - 1 || selected || active === index + 1} reduced={reduced}>
            <NavLink to={href} end data-slot="gooey-nav-item">{text}</NavLink>
          </Segment>
        })}
      </ul>
    </LazyMotion>
  </nav>
}
