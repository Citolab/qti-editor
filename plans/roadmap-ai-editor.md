# Roadmap: an AI editor next to the manual one

Written 2026-12-18. Status: investigation, nothing built. Comes **before** the probes
([roadmap-editor-probes.md](roadmap-editor-probes.md)): the AI can change all of an item; the
probes find out which parts ProseMirror can also let an author change by hand.

## The idea

- **AI edits everything.** The item is QTI 3 XML: the AI can change any of it (content, layout such
  as two columns, attributes, response declarations, response processing, feedback), also what no
  GUI offers.
- **Manual edits where ProseMirror can.** The ProseMirror editor stays for what it models well
  (text, marks, the interactions with a descriptor). What it cannot model stays visible but is not
  editable by hand: a non-editable island (`contenteditable=false`, a ProseMirror atom; probes P4),
  which the AI can still change.
- **Point and tell.** A preview mode that renders the item with qti-components, like "inspect
  element" in Chrome DevTools or the Claude desktop browser: hover highlights an element, click
  selects it, the author writes an annotation on it ("make this two columns", "this distractor is
  too easy", "add feedback here"). The AI gets the annotations with the elements they point at and
  returns a changed item.

One source of truth: **the item XML**. The ProseMirror document and the preview are views of it;
the AI's output is XML too.

## Phases

| #   | Phase                                                         | Needs  | Status |
| --- | ------------------------------------------------------------- | ------ | ------ |
| A0  | Investigate: what exists, and the questions below answered    | none   | todo   |
| A1  | AI edits the whole item: prompt in, validated XML out, a diff | A0     | todo   |
| A2  | The inspect preview: select an element, map it to the XML     | A0     | todo   |
| A3  | Annotations: several notes on elements, sent together         | A1, A2 | todo   |
| A4  | AI and manual together: islands for what PM cannot edit       | A1, probes P2 | todo |

```mermaid
flowchart LR
  A0["A0 investigate"] --> A1["A1 AI edits the item"]
  A0 --> A2["A2 inspect preview"]
  A1 --> A3["A3 annotations"]
  A2 --> A3
  A1 --> A4["A4 islands + manual"]
```

### A0 — investigate

- [ ] What other editors do: AI-first editors with a manual fallback (Cursor/v0-style "select and
      ask", Figma's AI, Notion AI on blocks), and DevTools-style inspect overlays. Note what to copy.
- [ ] What we already have: the `qti-roundtrip` MCP server (`validateQti`, `validateHtml`,
      `qti3ToPm`, `pmToQti3`), the qti-azure tools (spec lookup, `validate_qti_item`),
      `schema-gaps`, the roundtrip pipeline. An AI can use these as tools to check its own output.
- [ ] Where it runs. The repo is packages-first (`AGENTS.md`): the packages offer the pieces (a
      selection → XML path mapper, an annotation model, an apply-patch-and-validate step), the host
      app owns the AI call, the key and the UI. No API key in the browser.
- [ ] Whole item or patch: does the AI return the whole XML, or edits against it (an XPath plus new
      markup)? A patch keeps unrelated content byte-equal and is easier to review.
- [ ] Prototype in this conversation's tools first: Claude with the qti-roundtrip and qti-azure MCP
      servers editing a fixture item from a written annotation, before any UI.

### A1 — AI edits the whole item

- [ ] Input: the item XML, the author's request, the QTI references it may need.
- [ ] Output validated before it is shown: XSD (`validateQti`), then the editor's import
      (`qti3ToPm`), then render in qti-components. An invalid answer goes back to the AI with the
      error, a few times at most.
- [ ] The author sees a diff (XML and rendered before/after) and accepts or rejects. Undo is one
      step.
- [ ] Scoring changes are shown apart: a changed response declaration or response processing is
      the easiest thing to miss.

### A2 — the inspect preview

- [ ] The item rendered by qti-components (as the runtime harness in `apps/e2e` does), with an
      overlay: hover outlines the element with its tag name, click selects it, Esc clears.
- [ ] Map the rendered element back to the XML node. qti-components renders the item's own
      elements (same tag names, light DOM where it can), so a path from the item body root mostly
      equals the XML path; where a transform or shadow DOM breaks that, the mapping says so. Decide:
      a `data-` id stamped on every node before rendering and removed on export, or a path.
- [ ] The same selection in the ProseMirror view where the node is modelled, so both views point at
      the same thing.

### A3 — annotations

- [ ] A note pinned to a selected element; several notes per item; each with its element's XML
      path, its outer XML and a screenshot crop.
- [ ] "Apply" sends all open notes in one request; the result is one diff; notes the AI could not
      do stay open with its reason.
- [ ] Notes are not stored in the item (no non-QTI markup in exported QTI).

### A4 — AI and manual together

- [ ] What ProseMirror cannot model is an island (probes P4): visible, movable, deletable, not
      editable by hand; an "ask AI" action on it opens A3 with the island selected.
- [ ] After an AI edit, the ProseMirror document is rebuilt from the new XML; the probes' coverage
      table (probes P3) says which parts become hand-editable.
- [ ] Manual support grows where the AI is used most on islands: that is the order for new
      ProseMirror nodes.

## Open questions

- Which model and API, and the cost per edit (`claude-api` skill when we get there).
- Does an AI edit always go through the user's review, or may small ones apply directly?
- Packages vs. the extracted app `qti-editor-full-assessment`: which pieces live here.
