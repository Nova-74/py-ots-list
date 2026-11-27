// Adapted from Rare UI's Rail TOC. © 2026 Swami Malode. See THIRD_PARTY_RARE_UI.txt.
import { LazyMotion, domAnimation, m } from "motion/react"
import { useCallback, useEffect, useState, type CSSProperties } from "react"

export function RailToc({ title, items }: { title: string; items: readonly { id: string; label: string }[] }) {
  const [{ index: active, angle }, setAnchor] = useState({ index: 0, angle: 0 })
  const jump = useCallback((index: number) => {
    setAnchor((previous) => index === previous.index ? previous
      : { index, angle: index > previous.index ? 0 : 180 })
  }, [])

  useEffect(() => {
    function sync() {
      const reached = items.reduce((last, { id }, index) => {
        const heading = document.getElementById(id)
        return heading !== null && heading.getBoundingClientRect().top <= 96 ? index : last
      }, 0)
      const bottom = Math.ceil(window.scrollY + window.innerHeight) >= document.documentElement.scrollHeight
      jump(bottom && window.scrollY > 0 ? items.length - 1 : Math.max(0, reached))
    }
    sync()
    window.addEventListener("scroll", sync, { passive: true })
    window.addEventListener("resize", sync)
    return () => {
      window.removeEventListener("scroll", sync)
      window.removeEventListener("resize", sync)
    }
  }, [items, jump])

  return <nav className="charts-rail" data-slot="rail-toc" aria-label={title}>
    <p>{title}</p>
    <LazyMotion features={domAnimation} strict>
      <ul style={{ "--rail-position": `${active * 32 + 16}px` } as CSSProperties}>
          <m.li aria-hidden="true" className="chart-rail-plane" data-slot="rail-toc-plane"
            animate={{ y: active * 32, rotate: angle }} transition={{ type: "spring", stiffness: 140, damping: 26 }}>
            <svg viewBox="0 0 24 24" width="14" height="14" focusable="false"><path
              d="M12 22 3.5 3 12 6.5 20.5 3z" fill="currentColor" /></svg>
          </m.li>
        {items.map(({ id, label }, index) => <li key={id} data-reached={index <= active}>
          <a href={`#${id}`} aria-current={index === active ? "location" : undefined} onClick={() => jump(index)}>
            {label}
          </a>
        </li>)}
      </ul>
    </LazyMotion>
  </nav>
}
