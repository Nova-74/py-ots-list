// Adapted from Rare UI Hook Sidebar. © 2026 Swami Malode. See THIRD_PARTY_RARE_UI.txt.
import { MotionConfig, motion } from "motion/react"
import { useState } from "react"
import { Button } from "./button"

const railTransition = { type: "spring", stiffness: 420, damping: 34, mass: 0.7 } as const
const rowCenter = (index: number) => index * 40 + 20

function Rail({ y, preview }: { y: number; preview: boolean }) {
  return <motion.span aria-hidden="true" data-preview={preview} className="hook-rail"
    initial={false} animate={{ y }} transition={railTransition}>
    <svg viewBox="0 0 12 7" width="12" height="7" fill="none">
      <path d="M0.5 0a6 6 0 0 0 6 6H12" stroke="currentColor" />
    </svg>
  </motion.span>
}

export function HookSidebar({ label, items, value, onChange }: {
  label: string; items: { id: number; label: string }[]; value: number; onChange: (id: number) => void
}) {
  const active = items.findIndex(({ id }) => id === value)
  const [hover, setHover] = useState<number>()
  const clear = () => setHover(undefined)

  return <nav data-slot="hook-sidebar" aria-label={label} className="listing-sidebar" onMouseLeave={clear}>
    <MotionConfig reducedMotion="user">
      <div className="hook-items">
        {hover !== undefined && hover !== active && <Rail y={rowCenter(hover)} preview />}
        <Rail y={rowCenter(active)} preview={false} />
        {items.map((item, index) => <Button key={item.id} type="button" variant="ghost" data-slot="hook-sidebar-item"
          aria-current={index === active ? "true" : undefined} onClick={() => onChange(item.id)}
          onMouseEnter={() => setHover(index)} onFocus={() => setHover(index)} onBlur={clear}>
          <span title={item.label}>{item.label}</span>
        </Button>)}
      </div>
    </MotionConfig>
  </nav>
}
