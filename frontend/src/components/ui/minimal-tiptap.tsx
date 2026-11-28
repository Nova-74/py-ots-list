// Adapted from Aslam97/minimal-tiptap. © 2024 Aslam. See THIRD_PARTY_MINIMAL_TIPTAP.txt.
import type { ChainedCommands, JSONContent } from "@tiptap/core"
import { Blockquote } from "@tiptap/extension-blockquote"
import { Bold } from "@tiptap/extension-bold"
import { Document } from "@tiptap/extension-document"
import { HardBreak } from "@tiptap/extension-hard-break"
import { Heading, type Level } from "@tiptap/extension-heading"
import { HorizontalRule } from "@tiptap/extension-horizontal-rule"
import { Italic } from "@tiptap/extension-italic"
import { BulletList, ListItem, OrderedList } from "@tiptap/extension-list"
import { Paragraph } from "@tiptap/extension-paragraph"
import { Text } from "@tiptap/extension-text"
import { UndoRedo } from "@tiptap/extensions"
import { EditorContent, useEditor } from "@tiptap/react"
import { Bold as BoldIcon, Italic as ItalicIcon, List, ListOrdered, Minus, Quote } from "lucide-react"
import { useId } from "react"
import type { Translate } from "../../shared"
import { Button } from "./button"
import { Label } from "./label"
import { NativeSelect, NativeSelectOption } from "./native-select"

const levels = [2, 3, 4, 5, 6] as const
const extensions = [Document, Paragraph, Text, Heading.configure({ levels: [...levels] }), Bold, Italic,
  BulletList, OrderedList, ListItem, Blockquote, HorizontalRule, HardBreak, UndoRedo]

const toolbar = [
  { name: "bold", label: "formatBold", Icon: BoldIcon, apply: (chain: ChainedCommands) => chain.toggleBold() },
  { name: "italic", label: "formatItalic", Icon: ItalicIcon, apply: (chain: ChainedCommands) => chain.toggleItalic() },
  { name: "bulletList", label: "formatBullets", Icon: List, apply: (chain: ChainedCommands) => chain.toggleBulletList() },
  { name: "orderedList", label: "formatNumbers", Icon: ListOrdered, apply: (chain: ChainedCommands) => chain.toggleOrderedList() },
  { name: "blockquote", label: "formatQuote", Icon: Quote, apply: (chain: ChainedCommands) => chain.toggleBlockquote() },
  { name: "horizontalRule", label: "formatRule", Icon: Minus, apply: (chain: ChainedCommands) => chain.setHorizontalRule() },
] as const

function fromPlainText(value: string): JSONContent {
  return { type: "doc", content: value.split(/\r\n?|\n/).map((text) => ({
    type: "paragraph", content: text ? [{ type: "text", text }] : [],
  })) }
}

export default function MinimalTiptap({ t, document, plain, onChange, onError }: {
  t: Translate; document?: JSONContent | null; plain: string;
  onChange: (value: JSONContent | null) => void; onError: (code: string) => void;
}) {
  const id = useId()
  const editor = useEditor({
    extensions,
    content: document ?? fromPlainText(plain),
    enableInputRules: false,
    enablePasteRules: false,
    shouldRerenderOnTransaction: true,
    onUpdate: ({ editor }) => onChange(editor.isEmpty ? null : editor.getJSON()),
    editorProps: {
      attributes: { role: "textbox", "aria-multiline": "true", "aria-labelledby": id, class: "description-content" },
      handleDOMEvents: {
        paste(view, event) {
          event.preventDefault()
          const text = event.clipboardData?.getData("text/plain")
          if (text) {
            if (text.length > 4000 || [...text].length > 2000) onError("description_too_long")
            else view.pasteText(text, event)
          }
          return true
        },
        drop(_view, event) {
          event.preventDefault()
          return true
        },
      },
    },
  })
  const level = levels.find((value) => editor.isActive("heading", { level: value })) ?? 0

  return <div className="description-field">
    <Label id={id}>{t("description")}</Label>
    <div data-slot="minimal-tiptap" className="description-editor">
      <div role="group" aria-label={t("descriptionFormatting")} className="description-toolbar">
        <NativeSelect size="sm" aria-label={t("formatBlock")} value={level} onChange={(event) => {
          const level = Number(event.target.value) as Level | 0
          const chain = editor.chain().focus()
          if (level) chain.setHeading({ level }).run()
          else chain.setParagraph().run()
        }}>
          <NativeSelectOption value={0}>{t("formatParagraph")}</NativeSelectOption>
          {levels.map((value) => <NativeSelectOption key={value} value={value}>H{value}</NativeSelectOption>)}
        </NativeSelect>
        {toolbar.map(({ name, label, Icon, apply }) => <Button key={name} type="button" variant="ghost" size="icon-sm"
          aria-label={t(label)} title={t(label)} aria-pressed={name === "horizontalRule" ? undefined : editor.isActive(name)}
          onMouseDown={(event) => event.preventDefault()} onClick={() => apply(editor.chain().focus()).run()}>
          <Icon aria-hidden="true" />
        </Button>)}
      </div>
      <EditorContent editor={editor} />
    </div>
  </div>
}
