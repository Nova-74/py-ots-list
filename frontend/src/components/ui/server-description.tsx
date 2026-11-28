import type { JSONContent } from "@tiptap/core"
import { Fragment, createElement, type ReactNode } from "react"
import { Text } from "./layout"

const blocks = new Map([
  ["paragraph", "p"], ["bulletList", "ul"], ["orderedList", "ol"], ["listItem", "li"],
  ["blockquote", "blockquote"], ["horizontalRule", "hr"], ["hardBreak", "br"],
])
const headings = new Map([[2, "h2"], [3, "h3"], [4, "h4"], [5, "h5"], [6, "h6"]])
const marks = new Map([["bold", "strong"], ["italic", "em"]])

function renderNode(node: JSONContent, index: number): ReactNode {
  if (node.type === "text") {
    const text = node.marks?.reduce<ReactNode>((value, mark) => {
      const tag = marks.get(mark.type)
      return tag ? createElement(tag, null, value) : value
    }, node.text) ?? node.text
    return <Fragment key={index}>{text}</Fragment>
  }
  const tag = node.type === "heading" ? headings.get(node.attrs?.level) : blocks.get(node.type!)
  if (!tag) return null
  if (tag === "hr" || tag === "br") return createElement(tag, { key: index })
  return createElement(tag, { key: index }, node.content?.map(renderNode))
}

export function ServerDescription({ document, plain }: { document?: JSONContent | null; plain: string }) {
  if (document) return <div className="server-description description-content">{document.content?.map(renderNode)}</div>
  return plain ? <Text className="server-description">{plain}</Text> : null
}
