import { act, fireEvent, render, screen, within } from "@testing-library/react"
import type { Editor } from "@tiptap/core"
import { expect, it, vi } from "vitest"
import MinimalTiptap from "../src/components/ui/minimal-tiptap"
import { ServerDescription } from "../src/components/ui/server-description"
import { translator } from "../src/i18n"

it("supports the selected formats and treats clipboard text as literal text", () => {
  const change = vi.fn()
  const error = vi.fn()
  render(<MinimalTiptap t={translator("en")} plain={"First line\n\nThird line"} onChange={change} onError={error} />)
  const area = screen.getByRole("textbox", { name: "Description" }) as HTMLElement & { editor: Editor }
  const editor = area.editor
  expect(area.querySelectorAll("p")).toHaveLength(3)
  const styles = screen.getByRole("combobox", { name: "Text style" })
  expect(within(styles).getAllByRole("option").map((option) => option.textContent)).toEqual(["Paragraph", "H2", "H3", "H4", "H5", "H6"])
  expect(screen.queryByRole("button", { name: /image|link|underline|code/i })).not.toBeInTheDocument()
  fireEvent.change(styles, { target: { value: "2" } })
  expect(area.querySelector("h2")).toHaveTextContent("First line")
  fireEvent.change(styles, { target: { value: "0" } })
  expect(area.querySelector("h2")).toBeNull()

  for (const name of ["Bold", "Italic", "Bulleted list", "Numbered list", "Quote", "Horizontal rule"]) {
    const button = screen.getByRole("button", { name })
    expect(fireEvent.mouseDown(button)).toBe(false)
    fireEvent.click(button)
  }
  expect(area.querySelector("hr")).toBeInTheDocument()
  act(() => { editor.commands.clearContent() })
  expect(change).toHaveBeenLastCalledWith(null)

  const clipboard = (text: string) => ({ getData: vi.fn((format) => format === "text/plain" ? text : "<em>Rich</em>") })
  expect(fireEvent.paste(area)).toBe(false)
  expect(fireEvent.paste(area, { clipboardData: clipboard("") })).toBe(false)
  expect(fireEvent.paste(area, { clipboardData: clipboard("<em>Literal</em>") })).toBe(false)
  expect(area).toHaveTextContent("<em>Literal</em>")
  expect(area.querySelector("em")).toBeNull()
  fireEvent.paste(area, { clipboardData: clipboard("**Plain markdown**") })
  expect(area).toHaveTextContent("**Plain markdown**")
  expect(area.querySelector("strong")).toBeNull()
  fireEvent.paste(area, { clipboardData: clipboard("x".repeat(2001)) })
  fireEvent.paste(area, { clipboardData: clipboard("x".repeat(4001)) })
  expect(error).toHaveBeenCalledTimes(2)
  expect(error).toHaveBeenLastCalledWith("description_too_long")
  expect(fireEvent.drop(area)).toBe(false)
})

it("renders only fixed description elements and preserves legacy text literally", () => {
  const view = render(<ServerDescription plain="<strong>Legacy</strong>" />)
  expect(view.container.querySelector("p")).toHaveTextContent("<strong>Legacy</strong>")
  expect(view.container.querySelector("strong")).toBeNull()
  view.rerender(<ServerDescription plain="" document={{ type: "doc", content: [
    { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Rules", marks: [{ type: "bold" }, { type: "italic" }, { type: "underline" }] }] },
    { type: "heading" }, { type: "heading", attrs: { level: 1 } },
    { type: "paragraph" }, { type: "paragraph", content: [{ type: "text", text: "<b>Text</b>" }, { type: "hardBreak" }] },
    { type: "horizontalRule" }, { type: "image", attrs: { src: "https://example.test/banner.png" } },
  ] }} />)
  expect(view.container.querySelector("h2 em strong")).toHaveTextContent("Rules")
  expect(view.container.querySelector("br")).toBeInTheDocument()
  expect(view.container.querySelector("hr")).toBeInTheDocument()
  expect(view.container.querySelector("h1, img, u, b")).toBeNull()
  expect(screen.getByText("<b>Text</b>")).toBeInTheDocument()
  view.rerender(<ServerDescription plain="" document={{ type: "doc" }} />)
  expect(view.container.querySelector(".description-content")).toBeEmptyDOMElement()
  view.rerender(<ServerDescription plain="" />)
  expect(view.container).toBeEmptyDOMElement()
})
