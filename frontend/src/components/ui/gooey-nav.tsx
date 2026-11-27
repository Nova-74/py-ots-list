// Adapted from Rare UI's Gooey Nav. © 2026 Swami Malode. See THIRD_PARTY_RARE_UI.txt.
import { NavLink, useLocation } from "react-router-dom"

type NavItem = { label: string; href: string }

export function GooeyNav({ label, items }: { label: string; items: readonly [NavItem, NavItem] }) {
  const active = useLocation().pathname === items[1].href ? items[1].href : items[0].href

  return <nav aria-label={label} className="navigation" data-slot="gooey-nav">
    {items.map(({ href, label: text }, index) => <span key={href} className="gooey-segment">
      <NavLink to={href} end data-slot="gooey-nav-item" data-selected={href === active}>{text}</NavLink>
      {index === 1 && <svg key={active} className="gooey-neck" aria-hidden="true" focusable="false" viewBox="0 0 10 26" preserveAspectRatio="none">
        <path d="M0 0Q5 11 10 0L10 26Q5 15 0 26Z" fill="currentColor" />
      </svg>}
    </span>)}
  </nav>
}
