// Adapted from Rare UI's Inline AI Status. © 2026 Swami Malode. See THIRD_PARTY_RARE_UI.txt.
import { Search } from "lucide-react"

export function SearchingStatus({ label }: { label: string }) {
  return <span role="status" className="search-status" data-slot="ai-status">
    <Search aria-hidden="true" size={14} />
    <span>{label}</span>
  </span>
}
