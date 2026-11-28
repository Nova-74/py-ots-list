// Adapted from Rare UI FAQ. © 2026 Swami Malode. See THIRD_PARTY_RARE_UI.txt.
import { ChevronDown } from "lucide-react"
import { MotionConfig, motion } from "motion/react"
import { Fragment, useId, useState, type KeyboardEvent, type ReactNode } from "react"
import { Button } from "./button"
import { BrandImage } from "./layout"

export type FaqItem = { id: string; question: string; answer: ReactNode }

const questionSelector = '[data-slot="faq-question"]'
const steps: Partial<Record<string, (index: number, last: number) => number>> = {
  ArrowDown: (index) => index + 1,
  ArrowUp: (index) => index - 1,
  Home: () => 0,
  End: (_, last) => last,
}
const shift = { type: "spring", visualDuration: 0.32, bounce: 0.1 } as const
const send = { type: "spring", visualDuration: 0.38, bounce: 0.2 } as const
const MotionButton = motion.create(Button)

export function Faq({ items }: { items: FaqItem[] }) {
  const uid = useId()
  const [open, setOpen] = useState<string | null>(null)

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const target = event.target as HTMLElement
    const step = steps[event.key]
    if (!step || !target.matches(questionSelector)) return

    const buttons = Array.from(event.currentTarget.querySelectorAll<HTMLElement>(questionSelector))
    const next = step(buttons.indexOf(target), buttons.length - 1)
    event.preventDefault()
    buttons[(next + buttons.length) % buttons.length].focus()
  }

  return <MotionConfig reducedMotion="user">
    <div data-slot="faq" className="faq-thread" onKeyDown={onKeyDown}>
      {items.map(({ id, question, answer }) => {
        const expanded = open === id
        const questionId = `${uid}-${id}-question`
        const answerId = `${uid}-${id}-answer`
        return <Fragment key={id}>
          <MotionButton variant="secondary" id={questionId} data-slot="faq-question" aria-expanded={expanded}
            aria-controls={answerId} type="button" onClick={() => setOpen(expanded ? null : id)}
            layout="position" layoutDependency={open} transition={shift}>
            {question}<ChevronDown aria-hidden="true" />
          </MotionButton>
          <div id={answerId} role="region" aria-labelledby={questionId} hidden={!expanded}>
            {expanded && <motion.div data-slot="faq-answer" initial={{ opacity: 0, y: 8, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }} transition={send} style={{ originX: 1, originY: 1 }}>
              <div className="faq-reply">{answer}</div>
              <span className="faq-avatar" aria-hidden="true"><BrandImage /></span>
            </motion.div>}
          </div>
        </Fragment>
      })}
    </div>
  </MotionConfig>
}
