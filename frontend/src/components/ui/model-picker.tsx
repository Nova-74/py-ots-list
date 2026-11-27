// Adapted from Rare UI's Model Picker. © 2026 Swami Malode. See THIRD_PARTY_RARE_UI.txt.
import { ChevronDown, type LucideIcon } from "lucide-react"
import { Button } from "./button"
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger,
} from "./dropdown-menu"

export type PickerOption = { id: string; label: string }

export function ModelPicker({ label, icon: Icon, options, value, onChange }: {
  label: string; icon: LucideIcon; options: PickerOption[]; value: string; onChange: (value: string) => void
}) {
  const selected = options.find((option) => option.id === value) ?? options[0]

  return <DropdownMenu modal={false}>
    <DropdownMenuTrigger asChild>
      <Button type="button" variant={selected.id ? "secondary" : "ghost"} size="sm" className="filter-trigger"
        aria-label={selected.id ? `${label} (${selected.label})` : label} title={selected.label}>
        <Icon className="filter-icon" aria-hidden="true" />
        <span>{selected.id ? selected.label : label}</span>
        <ChevronDown aria-hidden="true" />
      </Button>
    </DropdownMenuTrigger>
    <DropdownMenuContent side="top" align="start" sideOffset={8} collisionPadding={8}
      className="filter-menu" aria-label={label} data-slot="model-picker">
      <DropdownMenuRadioGroup value={selected.id} onValueChange={onChange}>
        {options.map((option) => <DropdownMenuRadioItem key={option.id} value={option.id}>{option.label}</DropdownMenuRadioItem>)}
      </DropdownMenuRadioGroup>
    </DropdownMenuContent>
  </DropdownMenu>
}
