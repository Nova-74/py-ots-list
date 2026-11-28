import type { ComponentProps } from "react"
import { Dialog as DialogPrimitive } from "radix-ui"
import { XIcon } from "lucide-react"
import { Button } from "./button"
import { Box } from "./layout"

export const Dialog = DialogPrimitive.Root
export const DialogTitle = DialogPrimitive.Title
export const DialogDescription = DialogPrimitive.Description

export function DialogContent({ children, closeLabel, notifications, onClosed }: {
  children: ComponentProps<typeof DialogPrimitive.Content>["children"]
  closeLabel: string
  notifications: ComponentProps<typeof DialogPrimitive.Content>["children"]
  onClosed: () => void
}) {
  return <DialogPrimitive.Portal>
    <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/65" />
    <DialogPrimitive.Content
      data-slot="dialog-content"
      onCloseAutoFocus={(event) => { event.preventDefault(); onClosed() }}
      className="fixed inset-0 z-50 flex items-center justify-center outline-none"
      style={{ pointerEvents: "none" }}
    >
      <Box className="account-dialog pointer-events-auto relative flex w-[calc(100%-2rem)] max-w-[26rem] flex-col overflow-y-auto rounded-xl border bg-popover p-5 text-popover-foreground shadow-lg sm:p-7">
        {children}
        <DialogPrimitive.Close asChild>
          <Button type="button" size="icon-sm" variant="ghost" className="dialog-close" aria-label={closeLabel}>
            <XIcon aria-hidden="true" />
          </Button>
        </DialogPrimitive.Close>
      </Box>
      {notifications}
    </DialogPrimitive.Content>
  </DialogPrimitive.Portal>
}
