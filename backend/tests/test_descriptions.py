import pytest

from directory.descriptions import MAX_DEPTH, MAX_NODES, MAX_TEXT, InvalidDescription, validate_document


def node(kind, *children, **properties):
    return {"type": kind, "content": list(children), **properties}


def test_allowed_blocks_marks_and_literal_text():
    text = {"type": "text", "text": "<em>Literal</em>", "marks": [{"type": "bold"}, {"type": "italic"}]}
    paragraph = node("paragraph", text, {"type": "hardBreak"}, {"type": "text", "text": "Next line"})
    item = node("listItem", paragraph)
    document = node(
        "doc",
        node("heading", attrs={"level": 2}),
        node("heading", text, attrs={"level": 6}),
        node("blockquote", paragraph),
        node("bulletList", item),
        node("orderedList", item, attrs={"start": 1, "type": None}),
        {"type": "horizontalRule"},
    )
    assert validate_document(document) == "<em>Literal</em>\n" + "\n".join(
        ["<em>Literal</em>\nNext line"] * 3
    )


@pytest.mark.parametrize(
    "block",
    [
        42,
        {"type": []},
        {"type": "image", "attrs": {"src": "https://example.test/banner.png"}},
        {"type": "paragraph", "attrs": {"class": "extra"}},
        {"type": "paragraph", "content": {}},
        node("blockquote"),
        node("heading", attrs=[]),
        node("heading", attrs={}),
        node("heading", attrs={"level": True}),
        node("heading", attrs={"level": 1}),
        node("heading", attrs={"level": 7}),
        node("heading", attrs={"level": 2, "id": "sample"}),
        node("bulletList", node("listItem", node("heading", attrs={"level": 2}))),
        node("orderedList", node("listItem", node("paragraph")), attrs={"start": False}),
        node("orderedList", node("listItem", node("paragraph")), attrs={"start": 2}),
        node("orderedList", node("listItem", node("paragraph")), attrs={"type": "a"}),
        node("orderedList", node("listItem", node("paragraph")), attrs={"class": "extra"}),
        {"type": "horizontalRule", "attrs": {}},
        node("paragraph", {"type": "text", "text": 42}),
        node("paragraph", {"type": "text", "text": ""}),
        node("paragraph", {"type": "text", "text": "a", "attrs": {"color": "red"}}),
        node("paragraph", {"type": "text", "text": "a", "marks": {}}),
        node("paragraph", {"type": "text", "text": "a", "marks": [{"type": "bold"}] * 3}),
        node(
            "paragraph",
            {
                "type": "text",
                "text": "a",
                "marks": [{"type": "link", "attrs": {"href": "https://example.test"}}],
            },
        ),
        node("paragraph", {"type": "text", "text": "a\x00"}),
        node("paragraph", {"type": "text", "text": "a\ud800"}),
    ],
)
def test_description_allowlist_rejects_unsupported_content(block):
    with pytest.raises(InvalidDescription, match="^invalid_description$"):
        validate_document(node("doc", block))


def test_description_size_and_depth_are_bounded():
    with pytest.raises(InvalidDescription, match="^description_too_long$"):
        validate_document(node("doc", node("paragraph", {"type": "text", "text": "ą" * (MAX_TEXT + 1)})))
    with pytest.raises(InvalidDescription, match="^invalid_description$"):
        validate_document(node("doc", *[node("paragraph")] * MAX_NODES))
    nested = node("paragraph")
    for _ in range(MAX_DEPTH):
        nested = node("blockquote", nested)
    with pytest.raises(InvalidDescription, match="^invalid_description$"):
        validate_document(node("doc", nested))
