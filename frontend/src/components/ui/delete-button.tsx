// Adapted from Rare UI Delete Button. © 2026 Swami Malode. See THIRD_PARTY_RARE_UI.txt.
import { Check, X } from "lucide-react"
import { MotionConfig, motion } from "motion/react"
import { useRef, useState } from "react"
import { Button } from "./button"

export function DeleteButton({ label, confirmLabel, cancelLabel, disabled, onConfirm }: {
  label: string; confirmLabel: string; cancelLabel: string; disabled: boolean; onConfirm: () => void
}) {
  const [open, setOpen] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)

  function close() {
    setOpen(false)
    trigger.current!.focus()
  }

  return <MotionConfig reducedMotion="user">
    <motion.div data-slot="delete-button" className="listing-delete" initial={false}
      animate={{ width: open ? 128 : 40 }} transition={{ duration: 0.24 }}
      onKeyDown={(event) => { if (event.key === "Escape" && open) close() }}>
      <Button ref={trigger} type="button" size="icon" variant="ghost" disabled={disabled}
        aria-label={label} title={label} aria-expanded={open} onClick={() => setOpen(!open)}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
          <path d="M5 9v10a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V9" />
          <motion.g style={{ transformBox: "view-box", transformOrigin: "3px 6px" }}
            initial={false} animate={{ rotate: open ? -35 : 0 }}>
            <path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
          </motion.g>
        </svg>
      </Button>
      {open && <motion.div className="listing-delete-confirm" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
        <Button type="button" size="icon-sm" variant="ghost" className="listing-delete-action" disabled={disabled}
          aria-label={confirmLabel} title={confirmLabel} onClick={() => { close(); onConfirm() }}><Check aria-hidden="true" /></Button>
        <Button type="button" size="icon-sm" variant="ghost" aria-label={cancelLabel} title={cancelLabel}
          onClick={close}><X aria-hidden="true" /></Button>
      </motion.div>}
    </motion.div>
  </MotionConfig>
}
