// Adapted from Rare UI's Prompt Box. © 2026 Swami Malode. See THIRD_PARTY_RARE_UI.txt.
import type { ReactNode } from "react"
import { ArrowUp } from "lucide-react"
import { Button } from "./button"
import { Textarea } from "./textarea"

export function PromptBox({ query, placeholder, submitLabel, actions, status }: {
  query: string; placeholder: string; submitLabel: string; actions: ReactNode; status: ReactNode
}) {
  return <div data-slot="prompt-box" className="prompt-box">
    {status}
    <Textarea
      name="q"
      aria-label={placeholder}
      placeholder={placeholder}
      defaultValue={query}
      maxLength={120}
      rows={1}
      onKeyDown={(event) => {
        // Enter submits the search after the input method has committed the text.
        if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
          event.preventDefault()
          event.currentTarget.form!.requestSubmit()
        }
      }}
    />
    <div data-slot="prompt-box-actions" className="prompt-actions">
      <div className="filter-controls">{actions}</div>
      <Button type="submit" size="icon" className="rounded-full" aria-label={submitLabel}>
        <ArrowUp aria-hidden="true" />
      </Button>
    </div>
  </div>
}
