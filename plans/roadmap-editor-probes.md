# Roadmap: editor probes — what ProseMirror does with each piece of QTI

Written 2026-12-18. Status: idea, nothing built. Lane: `main` for P0–P3 (stories, tests, a
dev-only stylesheet: nothing a host sees); P4 decides its own lane.

Runs next to the AI editor's investigation ([roadmap-ai-editor.md](roadmap-ai-editor.md) A0), not
after it: P0, P1 and P5 depend on no AI decision, and they answer the question A4 depends on —
which parts of an item the author can also edit by hand; the rest becomes an island (P4) that only
the AI changes.

The authors are people used to Word, not people who know the XML (decided 2026-12-18,
`roadmap-ai-editor.md` → Who it is for). So the probes go in the order those authors meet things:
what Word's ribbon offers and what they paste from Word first, the rarer QTI phrasing elements
after.

## Why

We do not know, element by element and attribute by attribute, what the editor does with QTI it
is given: is it kept, unwrapped, renamed, dropped, does it come back on export, and can an author
still edit around it without breaking it? The regression stories (`apps/e2e/stories/item0NN-…`)
answer that per interaction, for whole items that the editor already supports. They never show the
small cases, and they never show the cases we do not support yet.

The idea: **many small stories, one per element or attribute**, each loading a minimal item, and a
real-event test per story that edits it. Start with the simple marks.

## Is it a good idea? Yes, with three adjustments

1. **Stories render, tests interact — already the rule** (`AGENTS.md` → Testing Architecture). The
   tests run in Vitest browser mode with the Playwright provider; `userEvent` there goes through
   CDP, so it already produces trusted events, the same as a Playwright test. No separate
   Playwright runner is needed. The existing tests import the story module's exports directly
   (`importItem003()`); Storybook's portable stories (`composeStories`) are the other way to do it
   and are worth it only if a probe needs the story's `args`/`loaders`/decorators in the test.
   Decided in P0.
2. **A stylesheet cannot paint what is not there.** ProseMirror's `DOMParser` unwraps an element the
   schema cannot match: it is gone from the document before anything renders. A stylesheet on the
   editor can only mark what the schema _kept_. So the "underline the unsupported" idea needs two
   views: the **source** (the input HTML, rendered, with the elements `findUnrepresentableElements`
   reports painted) next to the **editor** (what survived). `@citolab/prose-extensions/schema-gaps`
   already finds them; the probe only shows them (P2).
   What the schema _did_ keep but an author cannot create or edit (most marks since #89/#92:
   `abbr`, `dfn`, `bdo`, … — see `plans/authoring-ui-for-kept-content.md` → Inventory) _is_ in the
   editor DOM, so a stylesheet can paint that in the editor itself. Both stylesheets are generated
   from one manifest (P0), not written by hand.
3. **A non-editable island (`contenteditable=false`) for what we do not support is a schema
   change, not a stylesheet.** ProseMirror's version of it is an `atom` node (inline or block) with
   a NodeView that holds the original markup and renders it inert. That keeps the item lossless
   instead of silently unwrapping it. It touches the schema, export and the `schema-gaps` contract,
   so it is its own phase (P4) with a decision first — and it overlaps with the recovery markers
   that were removed on 2026-09-08 (`plans/surface-silent-document-load-failures.md`, historical).

## Phases

| #   | Phase                                                   | Needs  | Status |
| --- | ------------------------------------------------------- | ------ | ------ |
| P0  | The probe harness: one story shape, one test shape      | none   | todo   |
| P1  | Simple marks                                            | P0     | todo   |
| P2  | The gap view: source and editor side by side, painted   | P0     | todo   |
| P3  | The rest of the phrasing and block elements, attributes | P1, P2 | todo   |
| P4  | Unsupported content as a non-editable island            | P2     | idea   |
| P5  | Paste from Word: captured clipboard fixtures            | P0     | todo   |

```mermaid
flowchart LR
  P0["P0 harness"] --> P1["P1 simple marks"] --> P3["P3 the rest"]
  P0 --> P2["P2 gap view"] --> P3
  P2 --> P4["P4 non-editable island (decide first)"]
  P0 --> P5["P5 paste from Word"]
```

### P0 — the probe harness

- [ ] One story file per element family: `apps/e2e/stories/probes/<family>.probe.stories.ts`
      (e.g. `marks.probe.stories.ts`), one story per element. A story takes a minimal item body (a
      `qti-item-body` with one paragraph holding the element), imports it through the real pipeline
      (`qti3ToPm`/`roundtripQtiItem`, as ITEM001), mounts the editor and renders three panes: the
      source, the editor, the exported XML.
- [ ] The story module exports, per probe: `import<Name>()`, `export<Name>()` and the fixture
      string — the same shape the regression tests use, so the test imports them. Or
      `composeStories` (decide here; see "Is it a good idea" 1).
- [ ] What each probe records, as a file snapshot (`__file_snapshots__/probes/<name>.json`): the
      ProseMirror doc JSON after import, the exported XML, and the `schema-gaps` findings. A change
      in any of the three shows in review.
- [ ] A verdict per probe, one of: **kept** (round-trips byte-equal), **changed** (round-trips with
      a difference, named), **unwrapped** (the element is gone, its text stays), **dropped** (text
      gone too). The verdicts together are the coverage table (P3).
- [ ] **One deterministic manifest** that collects every verdict:
      `apps/e2e/stories/probes/__file_snapshots__/coverage.json`, one entry per element or
      attribute, sorted by family then tag, no timestamps, so a regenerated file only differs when a
      verdict does. The probe tests write it (as a file snapshot: a changed verdict fails the test
      until the snapshot is updated, and the diff shows in review). Shape per entry:

      ```json
      {
        "family": "marks",
        "tag": "abbr",
        "attrs": ["title"],
        "xsd": true,
        "verdict": "kept",
        "change": null,
        "create": false,
        "edit": false,
        "remove": "clear-formatting",
        "pmName": "abbr",
        "probe": "marks.probe.stories.ts#Abbr"
      }
      ```

      `verdict` and `change` come from the round trip; `create`, `edit` and `remove` from the real-event
      test (a command or menu entry exists and works / the attributes can be changed / how it goes
      away); `pmName` is the mark or node it became, `null` when unwrapped or dropped. The manifest
      is the only input of the gap stylesheets (P2) and the coverage report (P3).
- [ ] No `play` functions, no synthetic events (`AGENTS.md`). Queries through
      `shadow-dom-testing-library` or text, not `part`.

### P1 — simple marks

The phrasing elements QTI 3 allows in a `<p>`, one probe each: `strong`, `em`, `b`, `i`, `sub`,
`sup`, `small`, `code`, `kbd`, `samp`, `var`, `dfn`, `cite`, `q`, `abbr` (with `title`), `bdo`
(with `dir`), `bdi`, `span` (with `class`, `lang`, `xml:lang`), `br`. Check the list against the
XSD (`imsqti_asiv3p0p1_v1p0.xsd`) at the start; `u`, `s`, `mark`, `del`, `ins` are not offered
(`plans/authoring-ui-for-kept-content.md` → Principles) but get a probe each, since an imported
item may still carry them.

Order: what Word's ribbon has first (`strong`, `em`, `sub`, `sup`, `br`, and `u`/`s`/`mark`, which
arrive from Word pastes), then the rest. The rest still gets a probe, since imported items carry
them, but a gap there weighs less.

Per mark, with real events (`userEvent`, keyboard and mouse):

- [ ] Import → export round-trips (the verdict).
- [ ] Type inside the mark, at its start and at its end: does the new text join the mark? (The
      `inclusive` setting of the mark spec.)
- [ ] Select across the mark boundary and delete; undo restores it.
- [ ] Toggle it with its command or shortcut, where one exists.
- [ ] Two marks nested (`<strong><em>`) and overlapping: the order on export.
- [ ] Copy and paste the marked text inside the editor and from outside (HTML clipboard). Paste
      from Word is its own family (P5).

Findings that are bugs go to `docs/testing-findings.md`, as the regression suite does.

### P2 — the gap view

- [ ] A script `apps/e2e/scripts/probe-gaps-css.ts` (a `pnpm` script, run after the probes) that
      generates two dev-only stylesheets from `coverage.json`, never by hand:
  - `gaps.source.css` for the **source** pane: every tag with verdict `unwrapped` or `dropped`
    (a red wavy underline and an outline, the tag name in a `::before` badge). At runtime the pane
    also paints whatever `findUnrepresentableElements` reports for that item, so an element the
    manifest does not know yet still shows.
  - `gaps.editor.css` for the **editor** pane: every tag with verdict `kept` or `changed` but
    `create: false` or `edit: false` (an amber dotted underline, the tag and "not editable" /
    "not creatable" in a badge on hover), scoped to `.ProseMirror` so nothing leaks. The editor
    pane cannot show "unwrapped" or "dropped": that is what the source pane is for.
  - Deterministic output (sorted selectors, one rule per verdict class), committed, so a verdict
    change shows as a CSS diff too. A check in CI regenerates and fails on a difference.
- [ ] The editor stylesheet also works outside the probes: the example app
      (`apps/qti-example-editor`) can load it behind a dev toggle, so an author sees on a real item
      which marks they cannot edit yet. Still not shipped in a package.
- [ ] Not shipped: the script and both stylesheets live with the stories, as `dropped-content.css` does. A host's notice stays
      the host's (`schema-gaps` ships no renderer, `docs/architecture.md`).
- [ ] One "kitchen sink" probe per family that holds every element at once, so the painted source
      shows the whole family's state on one screen.

### P3 — the rest

- [ ] The same probes for the block elements (lists, tables with `caption`/`thead`/`colgroup`,
      `blockquote`, `pre`, `figure`, `hr`, headings), MathML, images and `object`, the global
      attributes (`id`, `class`, `lang`, `dir`, `data-*`, `aria-*`), and the QTI content elements
      (`qti-rubric-block`, `qti-printed-variable`, `qti-feedback-inline`/`-block`,
      `qti-template-inline`/`-block`, `qti-stimulus-body` placeholder).
- [ ] A coverage report generated from `coverage.json` by the same kind of script
      (`docs/probe-coverage.md` or a page on the site): element × verdict × "can be created" ×
      "can be edited" × "removed by", grouped by family, with a count per verdict at the top. It
      replaces the hand-kept inventory of `plans/authoring-ui-for-kept-content.md`, which then
      links to it; every entry with `create: false` or `edit: false` is a line of work there.
- [ ] That plan shrinks to what Word's ribbon offers: buttons for sub/sup, lists, tables, images,
      formulas and perhaps "language of selection". Authors used to Word do not know `abbr`,
      `dfn`, `samp` or `var` and will not look for them; those stay kept on import and are made
      through the AI editor. The coverage report says which of the rest are common enough in real
      items to earn a button later.

### P5 — paste from Word

Authors write items in Word and paste them in; it is likely the most common way content arrives.
The editor already handles it: `createSemanticPastePlugin` in
`packages/prose-extensions/src/prosemirror/paste-semantic-html/` (Word lists via `mso-list`, list
markers, `v:imagedata` pictures and clipboard bitmaps, `o:p`, `WordSection1`, `MsoTitle`,
`MsoQuote`, `b`/`i` to `strong`/`em`, foreign classes dropped) and `paste-rescue.ts` in prose-qti
(several blocks pasted into a one-block slot). Its tests use hand-written HTML that imitates Word;
nothing pins what Word really puts on the clipboard. Can run next to P1, needs only P0.

- [ ] **Captured fixtures, not imitations.** Copy from real documents in Word for Windows and Word
      for Mac (they differ), save the clipboard's `text/html` (and `text/plain`, and image files
      where present) under `apps/e2e/stories/probes/__fixtures__/word/<platform>/<name>.html`,
      with the Word version in a header comment. A small dev page that dumps the clipboard on paste
      makes capturing repeatable.
- [ ] One probe per kind of content, each pasted with a real paste event (`userEvent` with a
      `DataTransfer`), not by calling the plugin:
  - formatted text: bold, italic, underline, sub/sup, highlight, font colour;
  - lists: bulleted, numbered, nested, restarted numbering, a list continued after a paragraph;
  - headings (Word's built-in styles) and a title;
  - tables: simple, merged cells, a header row, Word table styles;
  - pictures: inline, floating, several in one paste;
  - equations (OMML): what arrives, and whether it can become MathML;
  - footnotes, comments and tracked changes in the copied range;
  - hyperlinks;
  - a whole test item as authors write it: a stem, a numbered list of options, an answer line.
- [ ] Each probe pastes into three places: a plain paragraph, a choice's text, an interaction
      prompt (`paste-rescue`'s case).
- [ ] Verdicts go into `coverage.json` as family `word-paste`, with the same `kept` / `changed` /
      `unwrapped` / `dropped`, plus `platform` and `wordVersion`; the coverage report (P3) gets a
      Word section. A `dropped` that matters (an equation, a footnote) is a finding in
      `docs/testing-findings.md`.
- [ ] Out of scope here: turning a pasted Word item into interactions automatically (the AI editor's
      job, `roadmap-ai-editor.md`); `.docx` import.

### P4 — unsupported content as a non-editable island (idea; decide first)

Instead of unwrapping what the schema cannot hold, keep it as an opaque atom: `contenteditable=false`
in the view, the original markup in an attribute, written back unchanged on export. The author can
move or delete it, not edit inside it.

This is not a nicety for later once the AI editor exists: it is what makes AI edits and hand edits
safe together (`roadmap-ai-editor.md` A4). Without it, an AI-made layout is unwrapped and lost on
export the first time an author fixes a typo by hand. Until it exists, a guard in the host: when
`schema-gaps` reports content the editor cannot hold, say so and do not save over the item
silently.

For the authors (people used to Word), an island must explain itself: text they cannot click into
and type in reads as a bug. A visible label ("Made with AI — ask AI to change this") and a click
that opens the AI comment box on it. And keep islands few: every family the probes show as
`unwrapped` and common in real items is a candidate for a real ProseMirror node instead.

Decide before building:

- Inline and block variants (an unsupported `<span>`-like element vs. an unsupported interaction)?
- Is it in `prose-extensions` (schema-agnostic, next to `schema-gaps`) or `prose-qti`?
- Does `schema-gaps` then report "kept as an island" instead of "dropped", and what do hosts that
  render its findings show?
- Is it opt-in per host (a node a host adds to its schema) — then non-breaking, `main` — or the
  default — then `next`?
- How does it relate to the removed recovery markers (2026-09-08), and why would it not end the
  same way (no caller)? A probe in P2 is its first caller.

## Not in this roadmap

- Interactions: the regression stories own them, one item each.
- The menus that create elements: `plans/authoring-ui-for-kept-content.md`.
