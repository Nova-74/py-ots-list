// Adapted from Rare UI Toast (https://www.rareui.com/components/toast).
// Copyright (c) 2026 Swami Malode. See THIRD_PARTY_RARE_UI.txt.
import { getSvgPath } from "figma-squircle"
import { X } from "lucide-react"
import { MotionConfig, motion } from "motion/react"
import { useLayoutEffect, useRef, useState } from "react"
import { Toaster as Sonner, toast as sonner, type ExternalToast } from "sonner"
import { Button } from "./button"

type ErrorOptions = Pick<ExternalToast, "id" | "duration" | "dismissible"> & {
  closeLabel: string
  action?: { label: string; onClick: () => void }
}

const inset = 10
const tile = 36
const tileRadius = 11
const squircle = (width: number, height: number, cornerRadius: number) =>
  getSvgPath({ width, height, cornerRadius, cornerSmoothing: 1 })
const tileClip = `path('${squircle(tile, tile, tileRadius)}')`

function ErrorCard({ id, title, closeLabel, action }: ErrorOptions & { id: string | number; title: string }) {
  const card = useRef<HTMLDivElement>(null)
  const [clip, setClip] = useState<string>()
  useLayoutEffect(() => {
    const element = card.current!
    function measure() {
      setClip(`path('${squircle(element.offsetWidth, element.offsetHeight, tileRadius + inset)}')`)
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  return <div className="pointer-events-auto w-full drop-shadow-md" data-slot="error-toast">
    <div ref={card} style={{ padding: inset, borderRadius: tileRadius + inset, clipPath: clip }}
      className="flex items-center gap-3 bg-popover text-popover-foreground ring-1 ring-border ring-inset">
      <motion.span aria-hidden="true" className="flex shrink-0 items-center justify-center bg-destructive text-white"
        style={{ width: tile, height: tile, clipPath: tileClip }} initial={{ scale: 0.85 }} animate={{ scale: 1 }}
        transition={{ type: "spring", stiffness: 320, damping: 24 }}>
        <X size={18} strokeWidth={3} />
      </motion.span>
      <p className="min-w-0 flex-1 text-sm leading-5 font-semibold wrap-break-word">{title}</p>
      {action ? <Button type="button" size="sm" variant="secondary" onClick={action.onClick}>{action.label}</Button>
        : <Button type="button" size="icon-sm" variant="ghost" aria-label={closeLabel} onClick={() => sonner.dismiss(id)}>
          <X aria-hidden="true" />
        </Button>}
    </div>
  </div>
}

export const toast = {
  error(title: string, { action, closeLabel, ...options }: ErrorOptions) {
    return sonner.custom((id) => <ErrorCard id={id} title={title} action={action} closeLabel={closeLabel} />, options)
  },
  dismiss: sonner.dismiss,
}

export function Toaster({ label }: { label: string }) {
  return <MotionConfig reducedMotion="user">
    <Sonner position="top-right" gap={10} offset={20} mobileOffset={12} duration={8000}
      containerAriaLabel={label} toastOptions={{ unstyled: true }} />
  </MotionConfig>
}
