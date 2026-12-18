# Roadmap: an AI editor next to the manual one

Written 2026-12-18. Status: investigation, nothing built. Comes **before** the probes
([roadmap-editor-probes.md](roadmap-editor-probes.md)): the AI can change all of an item; the
probes find out which parts ProseMirror can also let an author change by hand.

## Who it is for

Decided 2026-12-18: **the same authors who edit by hand today: people used to Word, not people who
know the XML.** That sets the bar for everything below:

- The hand-editing part should feel like Word, the AI part like Copilot in Word.
- What is neither (XML, islands, an inspect view) stays out of their way as much as possible. An
  XML view may exist for support and for the few who want it; nothing depends on it.
- Their words, not ours: "the correct answer", "points", "comment", never "response declaration",
  "island" or "annotation" in the UI.

## The idea

- **AI edits everything.** The item is QTI 3 XML: the AI can change any of it (content, layout such
  as two columns, attributes, response declarations, response processing, feedback), also what no
  GUI offers.
- **Manual edits where ProseMirror can.** The ProseMirror editor stays for what it models well
  (text, marks, the interactions with a descriptor). What it cannot model stays visible but is not
  editable by hand: a non-editable island (`contenteditable=false`, a ProseMirror atom; probes P4),
  which the AI can still change.
- **Point and tell, as Word comments.** The author selects something and adds a comment, the way
  they do in Word ("make this two columns", "this distractor is too easy", "add feedback here").
  The AI gets the comments with the elements they point at and changes the item. Selecting happens
  in the editor itself; a preview rendered by qti-components, with a DevTools-like hover and click,
  is only for what the editor does not show (layout, islands).

One source of truth: **the item XML**. The ProseMirror document and the preview are views of it;
the AI's output is XML too.

## What already exists: qti-coco

Coco (`../qti-coco`, the ProseKit editor extracted from this repo) already has conversational
authoring, built 2026-09 (`qti-coco/docs/conversational-authoring-plan.md`, all four milestones
done):

- A chat dock talking to `qti-agent` on Azure AI Foundry (pinned agent version), with the
  `qti-roundtrip` MCP server as its tool (`validateHtml`, `schemaToJson { manifest: true }`,
  `validateQti`).
- `packages/editor-kit` (`@citolab/qti-ai-core`, `-prosemirror`, `-ui`), private, written to move
  back here unchanged: a protocol and SSE transport, typed operations on the ProseMirror document
  (`insert`, `replace`, `remove`, `convert`, `setAttributes`, `setVocabulary`) validated against the
  schema and the answer key, clarification questions, proposal cards.
- Review through `prose-ai`'s `defineAiDiff()`: every change is staged and the author accepts or
  rejects it, per fragment or all at once.
- A known gap (`qti-coco/docs/agent-proposed-edits.md`): `prosemirror-changeset` does not encode
  node attributes, so a change to `correct-response` or `score` alone gives no diff fragment and
  needs a whole-document fallback.

So this roadmap does not start from zero, and the difference with Coco is the model: Coco edits the
**ProseMirror document** through typed operations, this roadmap edits the **XML**, so the AI can
also change what ProseMirror does not model. A0 decides whether the two meet (the kit's operations
plus an XML operation for the rest) or this replaces Coco's path. Coco stays the host that owns the
AI call, the key and the chat UI.

## Phases

| #   | Phase                                                         | Needs  | Status |
| --- | ------------------------------------------------------------- | ------ | ------ |
| A0  | Investigate: what exists, and the questions below answered    | none   | todo   |
| A1  | AI edits the whole item: prompt in, validated XML out, a diff | A0     | todo   |
| A2  | Select an element: in the editor, the preview for the rest    | A0     | todo   |
| A3  | Comments: several on elements, applied together, as in Word   | A1, A2 | todo   |
| A4  | AI and manual together: islands for what PM cannot edit       | A1, probes P2 | todo |

```mermaid
flowchart LR
  A0["A0 investigate"] --> A1["A1 AI edits the item"]
  A0 --> A2["A2 select an element"]
  A1 --> A3["A3 comments"]
  A2 --> A3
  A1 --> A4["A4 islands + manual"]
```

### A0 — investigate

- [ ] What other editors do, starting with what our authors know: Copilot in Word and Gemini in
      Google Docs (select and ask, comments, how undo behaves after an AI edit). Then AI-first
      editors with a manual fallback (Cursor/v0-style "select and ask", Figma's AI, Notion AI on
      blocks) and DevTools-style inspect overlays. Note what to copy.
- [ ] What we already have: the `qti-roundtrip` MCP server (`validateQti`, `validateHtml`,
      `qti3ToPm`, `pmToQti3`), the qti-azure tools (spec lookup, `validate_qti_item`),
      `schema-gaps`, the roundtrip pipeline. An AI can use these as tools to check its own output.
      And Coco's conversational authoring (above): read its plan, its kit and its live agent before
      designing anything new here.
- [ ] Where it runs. The repo is packages-first (`AGENTS.md`): the packages offer the pieces (a
      selection → XML path mapper, an annotation model, an apply-patch-and-validate step), the host
      app owns the AI call, the key and the UI. No API key in the browser.
- [ ] Whole item or patch: does the AI return the whole XML, or edits against it (an XPath plus new
      markup)? A patch keeps unrelated content byte-equal and is easier to review.
- [ ] Prototype in this conversation's tools first: Claude with the qti-roundtrip and qti-azure MCP
      servers editing a fixture item from a written annotation, before any UI.

### A1 — AI edits the whole item, applied directly

Decided 2026-12-18: **an AI edit goes straight into the item, no accept/reject step; undo is the
way back.** This is a change from Coco, where every AI change is staged for review.

- [ ] Input: the item XML, the author's request, the QTI references it may need.
- [ ] Output validated before it is applied: XSD (`validateQti`), then the editor's import
      (`qti3ToPm`), then render in qti-components. An invalid answer goes back to the AI with the
      error, a few times at most; one that stays invalid is not applied, and the chat says why.
- [ ] **One AI request is one undo step**, however many edits it makes. Decide in A0 where the
      history lives:
  - a ProseMirror transaction (the edits applied as one transaction): Coco's existing undo works,
    but only for what ProseMirror models;
  - an item-version stack at the XML level (undo restores the previous XML and rebuilds the
    ProseMirror document): also covers islands and response processing. Then ProseMirror's own
    history and this stack have to agree on one undo order.

  Either way, the requirement is the author's: **Ctrl+Z undoes the whole AI request in one step, in
  order with their own typing, and they never notice there are two histories.** Word users press
  Ctrl+Z without thinking; an undo that skips the AI edit, or undoes only half of it, is a bug.
- [ ] **Show what changed, without asking.** The changed elements are highlighted for a moment in
      the editor and the preview, and the chat lists them. No author action is needed.
- [ ] **Scoring changes cannot go unnoticed.** A changed response declaration or response processing
      (correct response, mapping, score, case sensitivity) is invisible in the preview, so it gets a
      notice that stays until dismissed: what changed, before and after, with undo next to it.
      Coco's gap shows why this needs its own check: an attribute-only change gives no changeset
      fragment, so compare the declarations before and after instead of relying on the diff.
- [ ] **The scoring notice in the author's words**: "The correct answer is now **B** (was C)",
      "This question is now worth 2 points (was 1)", "Capitals now count (was: ignored)". That
      needs, per interaction, a function that describes its correct response and scoring readably,
      from the declaration; it belongs next to each interaction's descriptor in `prose-qti`, so the
      attributes panel can use it too.
- [ ] Optional, not a gate: a "what did the AI change?" panel with the XML diff, for support and the
      few authors who want it. Not the way our authors check an edit: the highlight and the
      notices are.
- [ ] For Coco: its review step (`defineAiDiff`, accept toolbar) becomes optional or goes; the
      zero-fragment fallback is no longer needed when nothing is staged.

### A2 — selecting an element: in the editor first, the preview for the rest

- [ ] In the editor: the author's own selection (text, a node, an interaction) is what a comment
      points at. Map the ProseMirror position to the XML node the same way export does.
- [ ] For what the editor does not show (layout, islands): the item rendered by qti-components (as the runtime harness in `apps/e2e` does), with an
      overlay: hover outlines the element with its tag name, click selects it, Esc clears.
- [ ] Map the rendered element back to the XML node. qti-components renders the item's own
      elements (same tag names, light DOM where it can), so a path from the item body root mostly
      equals the XML path; where a transform or shadow DOM breaks that, the mapping says so. Decide:
      a `data-` id stamped on every node before rendering and removed on export, or a path.
- [ ] The same selection in the ProseMirror view where the node is modelled, so both views point at
      the same thing.

### A3 — comments

- [ ] Shaped like Word's comments: a comment in the margin, anchored to the selection, several per
      item. Under the hood each carries its element's XML path, its outer XML and a screenshot crop.
- [ ] "Apply comments" sends all open comments in one request; the result is one undo step; a
      comment the AI could not do stays open with its reason, as a reply in the comment.
- [ ] Comments are not stored in the item (no non-QTI markup in exported QTI).

### A4 — AI and manual together

- [ ] What ProseMirror cannot model is an island (probes P4): visible, movable, deletable, not
      editable by hand; an "ask AI" action on it opens A3 with the island selected.
- [ ] **An island explains itself.** Text a Word user cannot click into and type in reads as a
      bug. So it carries a visible label ("Made with AI — ask AI to change this") and a click on it
      opens the comment box with the island selected. And keep islands few: more ProseMirror
      coverage matters more with these authors, not less.
- [ ] **Islands are a hard requirement for mixing AI and hand edits**, not a later nicety. Today the
      editor unwraps what it cannot model: an AI-made two-column layout is lost on export after the
      author fixes a typo by hand. Until P4 exists, a guard: if the round trip would drop content
      (`schema-gaps` finds it), the editor says so and does not save over the item silently;
      or hand editing is off for an item with content the editor cannot hold.
- [ ] After an AI edit, the ProseMirror document is rebuilt from the new XML; the probes' coverage
      table (probes P3) says which parts become hand-editable.
- [ ] Manual support grows where the AI is used most on islands: that is the order for new
      ProseMirror nodes.

## Open questions

- Which model and API, and the cost per edit (`claude-api` skill when we get there).
- The kit in Coco (`packages/editor-kit`) or new packages here: which pieces come back to this repo,
  and does the XML path extend the kit's typed operations or replace them?
- Packages vs. the extracted app `qti-editor-full-assessment`: which pieces live here. A first
  cut: here the selection → XML mapper, the comment model, apply-and-validate and the readable
  scoring descriptions; in the app the AI call, the key, the chat and the comment UI. Decide early,
  so A1 and A2 are not built in the wrong repository.
