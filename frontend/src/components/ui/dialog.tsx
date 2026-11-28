import type { ComponentProps } from "react"
import { Dialog as DialogPrimitive } from "radix-ui"
import { XIcon } from "lucide-react"
import { Button } from "./button"

export const Dialog = DialogPrimitive.Root
export const DialogTitle = DialogPrimitive.Title
export const DialogDescription = DialogPrimitive.Description

export function DialogContent({ children, closeLabel, onClosed }: {
  children: ComponentProps<typeof DialogPrimitive.Content>["children"]; closeLabel: string; onClosed: () => void
}) {
  return <DialogPrimitive.Portal>
    <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/65" />
    <DialogPrimitive.Content
      data-slot="dialog-content"
      onCloseAutoFocus={(event) => { event.preventDefault(); onClosed() }}
      className="account-dialog fixed top-1/2 left-1/2 z-50 flex w-[calc(100%-2rem)] max-w-[26rem] -translate-x-1/2 -translate-y-1/2 flex-col overflow-y-auto rounded-xl border bg-popover text-popover-foreground p-5 shadow-lg outline-none sm:p-7"
    >
      {children}
      <DialogPrimitive.Close asChild>
        <Button type="button" size="icon-sm" variant="ghost" className="dialog-close" aria-label={closeLabel}>
          <XIcon aria-hidden="true" />
        </Button>
      </DialogPrimitive.Close>
    </DialogPrimitive.Content>
  </DialogPrimitive.Portal>
}
