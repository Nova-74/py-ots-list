import { fireEvent, render, screen } from "@testing-library/react"
import { expect, it, vi } from "vitest"
import { RailToc } from "../src/components/ui/rail-toc"

it("tracks reached headings, absent anchors and the bottom of the page", () => {
  vi.stubGlobal("scrollY", 0)
  try {
    render(<><RailToc title="On this page" items={[
      { id: "first", label: "Activity" }, { id: "second", label: "Movers" }, { id: "last", label: "Discord" },
    ]} /><section id="first" /><section id="second" /></>)
    const second = document.getElementById("second")!
    const rect = vi.spyOn(second, "getBoundingClientRect").mockReturnValue({ top: 120 } as DOMRect)
    fireEvent.scroll(window)
    expect(screen.getByRole("link", { name: "Activity" })).toHaveAttribute("aria-current", "location")
    rect.mockReturnValue({ top: 60 } as DOMRect)
    fireEvent.scroll(window)
    expect(screen.getByRole("link", { name: "Movers" })).toHaveAttribute("aria-current", "location")
    vi.stubGlobal("scrollY", 400)
    fireEvent.scroll(window)
    expect(screen.getByRole("link", { name: "Discord" })).toHaveAttribute("aria-current", "location")
  } finally {
    vi.unstubAllGlobals()
  }
})
