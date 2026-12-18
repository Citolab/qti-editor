# Authoring UI for the content the schema now keeps

## Why

The fidelity PRs of December 2026 (#85, #86, #87, #89, #90, #92, #94, #95, #98, #103, #109) made the
schema keep everything QTI 3 allows that an imported item carries: the phrasing elements, MathML,
table captions, the shared-stimulus placeholder, the global attributes, and the interaction
attributes the editor used to drop. Every one of them survives import → export now.

Keeping is not authoring. Almost none of it can be **created** from the editor, and many of the
attributes cannot be **changed**. Content an author deletes cannot be brought back except by
importing or pasting again. Take `<abbr>`: it is kept, it can be removed, and no menu creates it.

This plan turns the inventory below into UI, starting with a menu that creates the elements.

## Principles

- **Only QTI 3.** The menus offer nothing the XSD (`imsqti_asiv3p0p1_v1p0.xsd`) does not allow.
  `u`, `s`, `mark`, `del` and `ins` stay out (`u`, `del`, `ins` are not QTI 3; `s` and `mark` only
  arrived in 3.0.1).
- **Packages own the vocabulary, the app owns the chrome.** `prose-extensions` and `prose-qti`
  export commands, an `isActive` per item, i18n keys and a catalog describing each item. The menus
  are rendered by the host (`qti-editor-full-assessment`, and `apps/qti-example-editor` here as the
  reference integration). This is the split `AGENTS.md` asks for, and how
  `InteractionInsertItem` / `getInteractionInsertItems` already work.
- **The runtime look stays the runtime look.** Anything editor-only (a caption field, an
  abbreviation popover, a formula dialog) lives in a popover or the attributes panel, never in what
  the item renders.
- **One model for attributes.** `editableAttributes` plus the value's type decides the field
  (`plans/archive/simplify-attributes-panel.md`). Where an attribute has a closed set of values (`format`,
  `dir`), the set lives next to the node or mark spec, not in a panel config.
- **Non-breaking, so `main`.** New commands, exports and metadata entries add to the API; nothing is
  removed or renamed.

## Inventory (state after #92)

XSD: QTI 3.0.1. Round trip: one item holding every addition, `qti3ToPm` → `pmToQti3` on the built
packages. UI: the full app's toolbar, slash menu, insert menu and attributes panel.

### Elements

| Added | PR | QTI 3 XSD | Round trip | Create | Edit | Remove |
|---|---|---|---|---|---|---|
| `b`, `i`, `small`, `big`, `tt`, `abbr`, `acronym`, `cite`, `dfn`, `kbd`, `samp`, `var`, `q`, `sub`, `sup`, `bdo`, `bdi` (marks) | #89 | yes (`big`, `tt`, `acronym` obsolete in HTML5) | yes, with `q cite`, `bdo dir`, `bdi dir` | no; paste keeps them, except pasted `b`/`i` become `strong`/`em` | no: the panel shows nodes only, never marks | Clear formatting, but not inside interactions |
| `<math>` (inline atom, `source`) | #98 | yes | yes | no | raw `source` field in the panel | yes |
| `div data-stimulus-idref` | #86 | yes (`div` takes any attribute) | yes | no | raw fields in the panel | yes |
| table `<caption>` (table attribute) | #87 | yes | yes | no | raw `caption` field; never shown in the table | via that field |
| `span` with only global attributes | #92 | yes | yes | no | no (a mark) | Clear formatting |

### Attributes

| Added | PR | QTI 3 XSD | Round trip | Edit today |
|---|---|---|---|---|
| `class`, `id`, `lang`, `xml:lang`, `title` on paragraphs, headings, lists, tables, images and every mark | #92 | yes (`title` via any-attribute, named on `bdo`) | yes | nodes: raw fields in the panel; marks: no |
| text-entry `expected-length`, `pattern-mask`, `data-patternmask-message`, `format`, `base` | #85 | yes | yes | no: the text-entry editor replaces the field list |
| extended-text `format`, `base`, `data-patternmask-message` | #85 | yes | yes | no: the extended-text editor replaces the field list |
| choice `min-choices`, `data-min/max-selections-message` | #90 | yes | yes | no: the choice editor replaces the field list |
| order `min-choices`, `max-choices`, `data-min/max-selections-message` | #90 | yes | yes | read-only (not in `editableAttributes`) |
| inline-choice interaction `required`, `min-choices`, `data-min-selections-message` | #90 | yes | yes | read-only |
| match `min/max-associations`, `data-min/max-selections-message` | #103 | yes | yes | read-only |
| gap-match `min-associations`, `data-min/max-selections-message` | #103 | yes | yes | read-only |
| `qti-inline-choice fixed`; associable choice `fixed`, `match-group`; `qti-gap-text match-min`, `match-group`; `qti-gap match-group`, `required` | #94 | yes | yes | yes |
| rubric-block `class` | #95 | yes | yes | no: the rubric editor shows `use` and `view` only |
| select-point image `alt=""` | #109 | yes | yes | read-only (`editableAttributes: []`) |

## Phase 1: a menu that creates the elements

### Shape

A second menu next to the default insert menu, in two parts that share one catalog:

1. **"Text" dropdown in the toolbar**, after Bold / Italic / Code. Every inline mark, grouped:
   - *Position*: subscript, superscript, small.
   - *Meaning*: abbreviation, definition, citation, quotation, variable, keyboard input, sample
     output.
   - *Direction*: bidi isolate (`bdi`), bidi override (`bdo`).
   - *Language*: "Language of selection…" (`span lang`).

   Each entry shows its active state and toggles. This is the place authors look first.
2. **The same entries in a bubble menu** on a text selection, so marks work inside interactions
   (choices, prompts, gap texts), where the toolbar is far away. It is built on prose-qti's
   `selection-menu` shell; that shell moves to `prose-extensions` if marks outside interactions
   use it too.

Not offered: `b`, `i` (Bold and Italic make `strong` and `em`), and the HTML5-obsolete `big`, `tt`,
`acronym`. They stay in the schema, so an imported item keeps them, and the dropdown shows them as
active with a "Remove" action when the caret is in one. See open question 1.

The slash menu and the insert menu gain the **non-mark** elements: Formula (`<math>`), and in the
table handle menu, Caption.

### Package work (`prose-extensions`)

- `phrasingMarkCatalog`: per mark the tag, an i18n key, a group, `offered: boolean`, and the
  attributes to ask for (`abbr` → `title` "Written out", `dfn` → `title`, `q` → `cite`, `bdo` →
  `dir`, required). Exported from `./html-schema`, next to the specs.
- Commands per mark: `togglePhrasingMark(tag, attrs?)`, `setMarkAttrs(tag, attrs)`, and
  `removeMarkAt(tag)` for the mark around the caret. ProseKit gets
  `definePhrasingMarkCommands()` in `./prosekit`; plain ProseMirror gets the same functions as
  `Command`s.
- **Mark popover** (`./mark-popover`): with the caret inside a mark that has attributes (`abbr`,
  `dfn`, `q`, `bdo`, `bdi`, a `span` with `lang`/`title`), a small popover shows them as fields
  with Remove. This is where `title` and `lang` on marks become editable; the panel cannot show
  marks.
- `strong` / `em` active state: Bold is active on `b` too, Italic on `i`, and toggling off removes
  both, so an imported `<b>` behaves like bold for the author.
- `clearFormatting` inside interactions: it now skips interaction subtrees as a whole. It should
  clear marks inside a choice or prompt when the selection lies within it.

### Package work (`prose-qti`)

- **Formula.** `insertFormula(source)` and a formula dialog: a MathML source field with a live
  preview, which the existing node view (`createMathmlNodeView`) already renders. Double-clicking a
  formula opens the same dialog. Offered in the insert menu and the slash menu, in every content
  that names `mathml` (paragraphs, choices, prompts, gap texts, hottext, inline choices). TeX input
  is open question 3.
- **Caption.** `setTableCaption(text | null)` in `prose-extensions` (`table-caption.ts`), offered
  as "Add caption / Remove caption" in the table handle menu. The caption shows above the table as
  an editor-only decoration that can be edited in place (closes `docs/testing-findings.md` #33).
- **Shared-stimulus placeholder.** `insertSharedStimulusPlaceholder(identifier)`, only offered when
  the host passes the stimuli of the package (the package builder knows them). Without that list
  there is nothing sensible to point at, so the host decides whether to offer it.

### App work (full app, after a release)

- The "Text" dropdown and the bubble menu, rendered from the catalog.
- Mount the mark popover; add Formula to the insert and slash menus; add Caption to the table
  handle.

### Tests

Per offered item, a browser test in `apps/e2e` with trusted events: create it through the menu, then
export it, and assert the element (and its attributes) in the XML. One test per removal path:
the dropdown's Remove, the popover's Remove, Clear formatting inside a choice.

## Phase 2: make the attributes editable

Most of this is adding names to `editableAttributes` and fields to the friendly editors. The
friendly editors live in the app; the lists live in `prose-qti` metadata.

| Interaction | Add | Where |
|---|---|---|
| choice | "Selection limits": `min-choices` (number), the two messages (text) | choice friendly editor, below the class buttons |
| order | `min-choices`, `max-choices`, the two messages | `editableAttributes` |
| inline choice | `required` (checkbox), `min-choices`, the message | `editableAttributes` |
| match, match tabular | `min-associations`, `max-associations`, the two messages | `editableAttributes` |
| gap match | `min-associations`, the two messages | `editableAttributes` |
| text entry | `expected-length`, `pattern-mask` with presets (whole number, decimal, letters), its message; `format` and `base` in an "Advanced" fold | text-entry friendly editor |
| extended text | `format` (plain / preformatted / xhtml) as a select; `base` and the message in "Advanced" | extended-text friendly editor |
| rubric block | `class` in "Advanced" | rubric friendly editor |
| select point | `imageAlt` ("Image description") | `editableAttributes` |
| every node | `lang` as a language picker, `title`; `class` and `id` in "Advanced" | generic panel, one shared "Global" section |

Friendly editors replace the generic field list today, so every attribute a friendly editor does
not show is invisible. Change that once: the generic panel renders the attributes the friendly
editor does not claim, under its fields. Then a new kept attribute is never hidden by accident.

A message attribute only matters together with its limit, so it is shown next to it and disabled
while the limit is unset.

## Phase 3: the raw fields

When phases 1 and 2 are in, the remaining raw fields (`source`, `caption`, `data-stimulus-idref`)
are covered by the dialog, the in-place caption and the placeholder command. Give those node types
`editableAttributes: []` so the panel shows them read-only instead of as bare text boxes.

## Order

1. Phase 1 catalog and commands in `prose-extensions`, with the dropdown in
   `apps/qti-example-editor` and its tests. One PR.
2. Mark popover (`title`, `lang`, `cite`, `dir`). One PR.
3. Formula dialog and insert. One PR.
4. Caption in the table handle. One PR.
5. Phase 2, one PR per row group (selection limits; association limits; text entry and extended
   text; global attributes section).
6. Phase 3, together with the last of the above.
7. Full app: one PR per step, once the packages are released.

## Open questions

1. Offer `b` and `i` (and `big`, `tt`, `acronym`) in the dropdown, or keep them import-only as
   proposed?
2. Toolbar dropdown, bubble menu, or both (proposed: both, one catalog)?
3. Formula input: MathML source with preview (proposed for now), TeX converted to MathML, or a
   visual editor such as MathLive?
4. Which languages the language picker offers: a short list (nl, en, de, fr, es, fy) or free input?
5. Should the shared-stimulus placeholder be offered at all in the item editor, or only by the
   package builder?
