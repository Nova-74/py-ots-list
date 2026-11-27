import { render, screen } from "@testing-library/react"
import { MemoryRouter } from "react-router-dom"
import { expect, it, vi } from "vitest"
import { GooeyNav, neckPath } from "../src/components/ui/gooey-nav"

it("draws the connection only while the seam is close enough", () => {
  expect(neckPath(0)).toBe("")
  expect(neckPath(14)).toBe("")
  expect(neckPath(1)).toMatch(/^M13 0 Q13\.5 .+14 0 L14 100 Q13\.5 .+13 100 Z$/)
})

it("shows the detached active item immediately with reduced motion", () => {
  vi.stubGlobal("matchMedia", vi.fn().mockReturnValue({ matches: true, addEventListener: vi.fn() }))
  try {
    render(<MemoryRouter initialEntries={["/charts"]}>
      <GooeyNav label="Main navigation" items={[
        { label: "Directory", href: "/" },
        { label: "Statistics", href: "/statistics" },
        { label: "Charts", href: "/charts" },
      ]} />
    </MemoryRouter>)
    const [, statistics, charts] = screen.getAllByRole("listitem")
    expect(statistics).toHaveStyle({ marginLeft: "-1px" })
    expect(charts).toHaveStyle({ marginLeft: "14px" })
    expect(screen.getByRole("link", { name: "Charts" })).toHaveAttribute("aria-current", "page")
  } finally {
    vi.unstubAllGlobals()
  }
})
