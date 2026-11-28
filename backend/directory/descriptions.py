import re

MAX_TEXT = 2000
MAX_NODES = 128
MAX_DEPTH = 8
INVALID_TEXT = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f\ud800-\udfff]")
BLOCKS = {"paragraph", "heading", "blockquote", "bulletList", "orderedList", "horizontalRule"}
INLINE = {"text", "hardBreak"}
CHILDREN = {
    "doc": BLOCKS,
    "paragraph": INLINE,
    "heading": INLINE,
    "blockquote": BLOCKS,
    "bulletList": {"listItem"},
    "orderedList": {"listItem"},
    "listItem": BLOCKS,
}


class InvalidDescription(ValueError):
    pass


def check_text(text):
    if INVALID_TEXT.search(text):
        raise InvalidDescription("invalid_description")
    return text


def validate_document(document):
    nodes = 0

    def read(node, allowed, depth):
        nonlocal nodes
        nodes += 1
        if depth > MAX_DEPTH or nodes > MAX_NODES or not isinstance(node, dict):
            raise InvalidDescription("invalid_description")
        kind = node.get("type")
        if not isinstance(kind, str) or kind not in allowed:
            raise InvalidDescription("invalid_description")
        if kind == "text":
            text = node.get("text")
            marks = node.get("marks", [])
            if node.keys() - {"type", "text", "marks"} or not isinstance(text, str) or not text:
                raise InvalidDescription("invalid_description")
            if not isinstance(marks, list) or len(marks) > 2:
                raise InvalidDescription("invalid_description")
            if any(mark not in ({"type": "bold"}, {"type": "italic"}) for mark in marks):
                raise InvalidDescription("invalid_description")
            return check_text(text)
        if kind in {"horizontalRule", "hardBreak"}:
            if node.keys() != {"type"}:
                raise InvalidDescription("invalid_description")
            return "\n" if kind == "hardBreak" else ""

        attributes = {"attrs"} if kind in {"heading", "orderedList"} else set()
        if node.keys() - ({"type", "content"} | attributes):
            raise InvalidDescription("invalid_description")
        attrs = node.get("attrs", {})
        if kind in {"heading", "orderedList"} and not isinstance(attrs, dict):
            raise InvalidDescription("invalid_description")
        if kind == "heading":
            level = attrs.get("level")
            if attrs.keys() != {"level"} or type(level) is not int or not 2 <= level <= 6:
                raise InvalidDescription("invalid_description")
        if kind == "orderedList":
            start = attrs.get("start", 1)
            if (
                attrs.keys() - {"start", "type"}
                or type(start) is not int
                or start != 1
                or attrs.get("type") is not None
            ):
                raise InvalidDescription("invalid_description")

        content = node.get("content", [])
        if not isinstance(content, list) or (not content and kind not in {"paragraph", "heading"}):
            raise InvalidDescription("invalid_description")
        children = [read(child, CHILDREN[kind], depth + 1) for child in content]
        if kind == "listItem" and content[0]["type"] != "paragraph":
            raise InvalidDescription("invalid_description")
        return ("" if kind in {"heading", "paragraph"} else "\n").join(children)

    text = read(document, {"doc"}, 0)
    if len(text) > MAX_TEXT:
        raise InvalidDescription("description_too_long")
    return text.strip()
