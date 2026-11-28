import { readFileSync, readdirSync } from "node:fs"
import path from "node:path"
import { parseSync } from "oxc-parser"
import { expect, it } from "vitest"

const root = path.resolve("src")
const primitives = new Set([
  "ai-status", "badge", "button", "button-group", "chart", "delete-button", "dialog", "discord-icon", "dropdown-menu", "empty", "faq", "gooey-nav", "hook-sidebar", "input",
  "label", "layout", "minimal-tiptap", "model-picker", "native-select", "prompt-box", "server-description", "table", "textarea", "toast",
].map((name) => path.join(root, "components", "ui", name + ".tsx")))
const framework = new Set(["react", "react-dom/client", "react-router-dom", "lucide-react"])

function violations(file: string, code: string) {
  const { program, errors } = parseSync(file, code)
  expect(errors).toEqual([])
  const results: string[] = []
  const visit = (entry: unknown) => {
    if (!entry || typeof entry !== "object") return
    const node = entry as {
      type?: string
      name?: { type: string; name: string }
      source?: { value: string }
      specifiers?: unknown[]
      start: number
    }
    const line = () => code.slice(0, node.start).split("\n").length
    if (node.type === "JSXOpeningElement" && node.name?.type === "JSXIdentifier"
      && /^[a-z]/.test(node.name.name)) {
      results.push(`${file}:${line()} <${node.name.name}>`)
    }
    if (node.type === "ImportDeclaration" && node.specifiers?.length) {
      const source = node.source!.value
      if (!source.startsWith(".") && !source.startsWith("@/") && !framework.has(source)) {
        results.push(`${file}:${line()} imports ${source}`)
      }
    }
    Object.values(node).forEach(visit)
  }
  visit(program)
  return results
}

it("keeps native JSX and third-party UI outside product views", () => {
  const files = readdirSync(root, { recursive: true, encoding: "utf8" })
    .filter((file) => /\.tsx$/.test(file) && !primitives.has(path.join(root, file)))
  expect(files.flatMap((file) => violations(file, readFileSync(path.join(root, file), "utf8")))).toEqual([])
})

it("identifies a native button and an unapproved component import", () => {
  expect(violations("Example.tsx", 'import { Fancy } from "other-ui"\nconst Example = () => <Fancy><button /></Fancy>')).toEqual([
    "Example.tsx:1 imports other-ui",
    "Example.tsx:2 <button>",
  ])
})
