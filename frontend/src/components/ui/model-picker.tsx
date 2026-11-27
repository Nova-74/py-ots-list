// Model Picker adapted from Rare UI. © 2026 Swami Malode. See THIRD_PARTY_RARE_UI.txt.
// Uses the shadcn/ui Popover and Command composition.
import { Command } from "cmdk"
import { Check, ChevronDown, Search, type LucideIcon } from "lucide-react"
import { Popover } from "radix-ui"
import { useState } from "react"
import { Button } from "./button"

export type PickerOption = { id: string; label: string }

export function ModelPicker({ label, searchLabel, emptyLabel, icon: Icon, options, value, onChange }: {
  label: string; searchLabel: string; emptyLabel: string; icon: LucideIcon
  options: PickerOption[]; value: string; onChange: (value: string) => void
}) {
  const [open, setOpen] = useState(false)
  const selected = options.find((option) => option.id === value) ?? options[0]

  return <Popover.Root open={open} onOpenChange={setOpen}>
    <Popover.Trigger asChild>
      <Button type="button" variant={selected.id ? "secondary" : "ghost"} size="sm" className="filter-trigger"
        aria-label={selected.id ? `${label} (${selected.label})` : label} title={selected.label}>
        <Icon className="filter-icon" aria-hidden="true" />
        <span>{selected.id ? selected.label : label}</span>
        <ChevronDown aria-hidden="true" />
      </Button>
    </Popover.Trigger>
    <Popover.Portal>
      <Popover.Content side="top" align="start" sideOffset={8} collisionPadding={8} aria-label={label}
        className="filter-menu z-50 rounded-md border bg-popover text-popover-foreground shadow-md" data-slot="model-picker">
        <Command label={label} className="filter-command">
          <div className="filter-search">
            <Search size={15} aria-hidden="true" />
            <Command.Input placeholder={searchLabel} />
          </div>
          <Command.List className="filter-options">
            <Command.Empty className="filter-empty">{emptyLabel}</Command.Empty>
            {options.map((option) => <Command.Item key={option.id} value={option.id || "*"} keywords={[option.label]}
              data-chosen={option.id === selected.id} className="filter-option" onSelect={() => {
                onChange(option.id)
                setOpen(false)
              }}>
              {option.label}<Check size={15} aria-hidden="true" />
            </Command.Item>)}
          </Command.List>
        </Command>
      </Popover.Content>
    </Popover.Portal>
  </Popover.Root>
}
