# @citolab/prose-qti

## 2.0.0-next.0

### Major Changes

- [#123](https://github.com/Citolab/qti-editor/pull/123) [`dff912e`](https://github.com/Citolab/qti-editor/commit/dff912e60a85d590fe53e58a8b51dfd752e9ba7b) Thanks [@herrKlein](https://github.com/herrKlein)! - Move to qti-components 10 (`@citolab/qti-components` 10.0.0-next.92; `@qti-components/theme` 3, `base` 3, `interactions-core` 3 and the interactions on their `next` majors). These are prereleases, pinned exactly.
  
  The editor's interaction previews now use theme 3's part and state names (qti-components `CONTRACT.md` §3), and only those: the 9.x names are gone, as they are in qti-components 10.0.
  
  - states: `chip` (was `drag`) and `drop` (was `droppable`) on chips and drop targets;
  - parts: the bank is `bank` (was `drags`), a placed chip is `chip` (was `drag`; a gap-match chip also `text`), its handle and text are forwarded as `chip-control` and `chip-label` (were `drag-control` and `drag-label`); the choices slot is `choices` (was `slot`); the tabular match grid has `columns`, `rows`, `cells`, `cell`, `column-header`, `row-header` (were `cols-wrap`, `rows-wrap`, `checkbox-grid`, `input-cell`, `c-header`, `r-header`); the inline-choice arrow is `icon` (was `dropdown-icon`).
  
  A host stylesheet that selects the old names on these elements no longer matches; move it to the new ones (old → new as listed).
  
  `core-css.css`'s editor state hooks (`editor-states.css`) are no longer in `@layer qti-components.overrides`, which theme 3 does not declare: they are unlayered, so they win over the theme whatever the load order.
  
  Look: the previews take theme 3's look (less space around an item, rubric blocks as callouts, padded hottext boxes, the grip glyph). A gap-text placed as often as it may be now shows dimmed in the bank: the editor marks it `disabled`, which theme 3 paints and theme 2 did not. (The runtime marks such a chip `used`, which theme 3 shows as a hole.)

### Patch Changes

- Updated dependencies [[`dff912e`](https://github.com/Citolab/qti-editor/commit/dff912e60a85d590fe53e58a8b51dfd752e9ba7b)]:
  - @citolab/prose-extensions@2.0.0-next.0

## 1.25.0

### Minor Changes

- [#92](https://github.com/Citolab/qti-editor/pull/92) [`8ab3ec0`](https://github.com/Citolab/qti-editor/commit/8ab3ec066aa2644072464ea11f6850ccbd41f33e) Thanks [@Marcelh1983](https://github.com/Marcelh1983)! - `createQtiSchema()` (and `qtiBasicNodes` / `qtiBasicMarks`) keeps `class`, `id`, `lang`, `xml:lang` and `title`
  on item content, like the ProseKit schema: paragraphs, headings, lists, images, tables, the marks
  and a new `span` mark. So do `qti-prompt`, the paragraphs in a prompt or a choice, and
  `qti-simple-match-set`, in both schemas. The corpus keeps two classes it used to lose (ITEM008's and
  ITEM015's image classes).
  
  `lang` and `xml:lang` are kept apart: each is exported as the attribute it was imported as, and an
  element may carry both. The import keeps `xml:lang` under that name instead of turning it into
  `lang`. The item's own `xml:lang` still comes from the export context.
  
  New `qtiSemanticPasteOptions` (`@citolab/prose-qti/schema`) for the semantic paste plugin: keeps the
  `qti-*` class tokens of pasted HTML.
  
  `core-css.css` shows `.qti-hidden` and `.qti-visually-hidden` content in the editor, outlined, so it
  can be edited; the exported item keeps the class.

- [#93](https://github.com/Citolab/qti-editor/pull/93) [`f05abde`](https://github.com/Citolab/qti-editor/commit/f05abde8c314df899be604a49c6b675c8e9f7af6) Thanks [@Marcelh1983](https://github.com/Marcelh1983)! - `qtiLayoutDivLockPlugin` lets two kinds of transaction change the number of layout wrappers: one
  marked with the new `QTI_LAYOUT_DIV_UNLOCK_META` export (for a host command that changes the layout
  on purpose), and prosemirror-history's undo/redo. Before this, the lock rejected both, so a host
  could not offer a layout switch without dropping the plugin, and could not undo one. Undo from
  outside prosemirror-history (y-prosemirror, say) is still rejected when it changes the count.

- [#98](https://github.com/Citolab/qti-editor/pull/98) [`a15dec0`](https://github.com/Citolab/qti-editor/commit/a15dec002204fca46a4910119e555d868607f869) Thanks [@Marcelh1983](https://github.com/Marcelh1983)! - Keep MathML through import and export. A `<math>` formula used to be dropped on load, with only its
  digits left as text. It now round-trips in running text and in interactions:
  
  - `qti-simple-choice` and `qti-prompt` paragraphs accept `(text | image | mathml)*`.
  - `qti-simple-associable-choice` is `inline*` and already accepted it.
  - `qti-inline-choice`, `qti-hottext` and `qti-gap-text` accept `(text | mathml)*`.
  
  The node reaches every host that uses the interactions:
  
  - `listInteractionSchemaNodeSpecs()` includes `mathml` for any selection, and with it
    `defineQtiInteractionsExtension()` and `defineQtiExtension()`.
  - `qtiBasicNodes`, and so `createQtiSchema()`, includes it.
  - `listInteractionPluginFactories()` and `listSelectedInteractionPluginFactories()` include its
    editor-only node view.
  
  A host that builds its schema from these functions needs no change. A host that lists the paragraph
  or choice node specs by hand must now define `mathml`, as it already must define `image`; use
  `qtiBasicNodes.mathml`.
  
  The inline-choice trigger shows a formula that is the correct choice as MathML, not as its text.

- [#85](https://github.com/Citolab/qti-editor/pull/85) [`265e27c`](https://github.com/Citolab/qti-editor/commit/265e27c24e263877371e387029e1421c9e4407b3) Thanks [@Marcelh1983](https://github.com/Marcelh1983)! - New helpers in `@citolab/prose-qti/components/shared` for QTI attributes a node keeps as authored
  through a round trip. `qtiAttributes` builds the NodeSpec fragment (`attrs`, `parse`, `domAttrs`):
  each attribute defaults to `null` and is written only when set, and an integer that does not parse
  is dropped instead of being written as `"NaN"` (`parseQtiInteger`). `reconcileKeptConstraint` is the
  composer side: it moves a kept limit that the author's edits have made contradictory back into range
  and reports it as a `ComposerWarning` with the new code `CONSTRAINT_RECONCILED`. The policy is in
  `docs/roundtrip-format.md`.

- [#89](https://github.com/Citolab/qti-editor/pull/89) [`f97dede`](https://github.com/Citolab/qti-editor/commit/f97dedeebc2cd4187602f56e5396d887d06e14b7) Thanks [@Marcelh1983](https://github.com/Marcelh1983)! - Keep the QTI 3 phrasing elements that had no mark: `<small>`, `<big>`, `<tt>`, `<abbr>`, `<acronym>`,
  `<cite>`, `<dfn>`, `<kbd>`, `<samp>`, `<var>`, `<q>`, `<sub>`, `<sup>`, `<bdo>` and `<bdi>`, and in
  the ProseKit base also `<code>`. The parser unwrapped them, so the text stayed and the markup was gone
  on the first save. `<b>` and `<i>` are now kept as written; before, they came back as `<strong>` /
  `<em>`. `<u>`, `<s>` and `<mark>` are not QTI 3 elements and are still not kept; `schema-gaps`
  reports them.
  
  - `@citolab/prose-extensions`: `phrasingMarkSpecs` in the `./html-schema` subpath (plain ProseMirror
    `MarkSpec`s, named for their tags, each parsing only its own tag), and `definePhrasingMarks()` in
    `./prosekit`, which `defineBasicExtension()` now includes, with no commands or keymaps. `q` keeps
    `cite`, `bdo` keeps `dir` and `title`, `bdi` keeps `dir`.
  - The semantic paste plugin turns a `<b>` / `<i>` pasted from another application into `<strong>` /
    `<em>`. A host without the plugin gets `b` / `i` marks from such a paste.
  - A host that also adds ProseKit's `defineSubscript()` / `defineSuperscript()` (QTI-Coco does) has
    two marks claiming `<sub>` / `<sup>`. The host's rank first, so they take the import, and they
    still exclude each other. Dropping them and adding only the commands avoids that. The same applies
    to ProseKit's `defineBold()` / `defineItalic()` for `<b>` / `<i>`, except that these marks win.
  - `@citolab/prose-qti`: `qtiBasicMarks` (and so `createQtiSchema()` and the conversion functions)
    includes the same marks, in the same nesting order.
  - `@citolab/prose-qti-node`: the Node conversion keeps them too.

- [#86](https://github.com/Citolab/qti-editor/pull/86) [`fa35ca9`](https://github.com/Citolab/qti-editor/commit/fa35ca9e996ec4246f4ac31fea12a16698c053f5) Thanks [@Marcelh1983](https://github.com/Marcelh1983)! - Keep the shared-stimulus placeholder `<div class="qti-shared-stimulus" data-stimulus-idref="…"></div>`
  through import and export. It was dropped on import, so an exported item lost the slot the
  qti-components runtime loads the item's `qti-assessment-stimulus-ref` into.
  
  - New `qtiSharedStimulus` atom node in `qtiBasicNodes`, so `createQtiSchema()` and the Node
    conversion functions have it. Only an empty `div[data-stimulus-idref]` matches; `class`, `id` and
    other `data-*` attributes are kept.
  - New `defineQtiBaseNodesExtension()` (`integration/interactions/prosekit`): `qtiLayoutDiv` and
    `qtiSharedStimulus` as ProseKit nodes. `defineQtiExtension()` now includes it, so the ProseKit path
    also keeps `qti-layout-row` / `qti-layout-colN` wrappers, which it used to drop.
  - `core-css.css` draws the empty slot in the editor as a dashed box labelled with its identifier
    (`--qti-edit-shared-stimulus-label`).

- [#87](https://github.com/Citolab/qti-editor/pull/87) [`661a738`](https://github.com/Citolab/qti-editor/commit/661a73869ae5f7d26b6d792819e84227e30f2f73) Thanks [@Marcelh1983](https://github.com/Marcelh1983)! - `createQtiSchema()` keeps a table's `<caption>` through import and export, so `qti3ToPm` → `pmToQti3`
  no longer drops it or turns its text into an extra table row. Only the caption's plain text is
  kept.

### Patch Changes

- [#94](https://github.com/Citolab/qti-editor/pull/94) [`c2700ea`](https://github.com/Citolab/qti-editor/commit/c2700ea44e2cf3e47dd5658d9c4d2313cc0159a2) Thanks [@Marcelh1983](https://github.com/Marcelh1983)! - Choices and gaps keep more of their QTI attributes through a load → save round trip: `fixed` on
  `qti-inline-choice`, `match-group` on `qti-simple-associable-choice`, `qti-gap-text` and `qti-gap`,
  `match-min` on `qti-gap-text` (written above 0, as on associable choices) and `required` on
  `qti-gap`. A newly inserted node writes none of them. The attributes panel offers inline-choice
  `fixed` as a checkbox, as it does for simple choices, and makes `match-group`, `match-min` and gap
  `required` editable, since each can make the authored correct response unreachable. Gaps and gap
  texts now have panel metadata, so their `identifier` is shown read-only like other choices'.

- [#82](https://github.com/Citolab/qti-editor/pull/82) [`5fdac77`](https://github.com/Citolab/qti-editor/commit/5fdac77b4a9b1aaf742eac463ae2fc78d0f7552b) Thanks [@Marcelh1983](https://github.com/Marcelh1983)! - `qti-gap-text` always writes `match-max`. It used to be written only above 1, so `match-max="0"`
  (unlimited: the chip may fill any number of gaps) was dropped and came back as 1 after a round trip,
  and a chip meant for several gaps could then be placed only once. At the default of 1 the attribute
  was dropped too; it is required by the QTI 3.0 schema, so every exported gap-match item was
  schema-invalid. This matches `qti-simple-associable-choice`, which always writes `match-max`.

- [#90](https://github.com/Citolab/qti-editor/pull/90) [`224a9a6`](https://github.com/Citolab/qti-editor/commit/224a9a6dfbb32d624343a2cd52ff5cb8bb425446) Thanks [@Marcelh1983](https://github.com/Marcelh1983)! - Choice, order and inline-choice interactions keep their authored selection limits through a load →
  save round trip: `min-choices` and `data-min-selections-message` on all three,
  `data-max-selections-message` on choice and order, `max-choices` on order and `required` on inline
  choice. A newly inserted interaction writes none of them. An imported limit that contradicts what
  the author has since edited is reconciled on export with a `CONSTRAINT_RECONCILED` warning:
  `min-choices` is lowered to what can be selected, and an order's `max-choices` is raised to the
  length of the correct order. A choice interaction's `orientation` attribute is imported as the
  `qti-orientation-*` class the class editor manages, unless the class already names one.

- [#84](https://github.com/Citolab/qti-editor/pull/84) [`7e99923`](https://github.com/Citolab/qti-editor/commit/7e99923b658295ae9e47c7a57eb061d2e6b77949) Thanks [@Marcelh1983](https://github.com/Marcelh1983)! - Importing an item no longer turns XML comments and processing instructions in `qti-item-body` into visible text. `roundtripXmlToPm` rebuilt every non-element node as a text node, so `<!-- author note -->` showed up as a paragraph and was written back as content on export. Only text and CDATA are imported as text now; comments and processing instructions are skipped.

- [#109](https://github.com/Citolab/qti-editor/pull/109) [`ec9234e`](https://github.com/Citolab/qti-editor/commit/ec9234e5f6a027b2db34d2154ff78daf1d039877) Thanks [@Marcelh1983](https://github.com/Marcelh1983)! - `alt=""` on an image now survives `qti3ToPm` → `pmToQti3`. The `createQtiSchema()` image node
  dropped an empty `alt` on export, and the select-point graphic dropped it on import, on export and
  in the composer. `alt=""` marks an image as decorative and the QTI 3.0 XSD requires `alt` on `img`,
  so those images were exported XSD-invalid. An image without `alt` is still exported without one;
  `alt=""` is not invented for it.

- [#91](https://github.com/Citolab/qti-editor/pull/91) [`8c9f5ad`](https://github.com/Citolab/qti-editor/commit/8c9f5ad17513784feb48f1a57114ea5c6dd348ad) Thanks [@Marcelh1983](https://github.com/Marcelh1983)! - `qtiLayoutDivNodeSpec` content is now `(paragraph | block)+` instead of `block+`, so ProseMirror
  fills an empty layout column with a paragraph. With `block+` the filler was whichever `block` node
  sorted first in the schema; in a ProseKit host that registers the layout div itself, that was the
  layout div, and deleting a column's only block (or `createAndFill` on a column) overflowed the
  stack. A column accepts the same content as before.

- [#103](https://github.com/Citolab/qti-editor/pull/103) [`58f23c6`](https://github.com/Citolab/qti-editor/commit/58f23c6b4c6d658ad1e7b2231dfc4abaa13d5590) Thanks [@Marcelh1983](https://github.com/Marcelh1983)! - Match and gap-match interactions keep their authored association limits through a load → save
  round trip: `max-associations` and `min-associations` on `qti-match-interaction` (both modes),
  `min-associations` on `qti-gap-match-interaction`, and `data-min-selections-message` /
  `data-max-selections-message` on both. A newly inserted interaction writes none of them, so the
  editor still sets no association limit of its own. A kept limit that the authored correct response
  contradicts is reconciled on export with a `CONSTRAINT_RECONCILED` warning: `max-associations` is
  raised to the number of correct pairs, `min-associations` lowered to it.

- [#83](https://github.com/Citolab/qti-editor/pull/83) [`e45cce6`](https://github.com/Citolab/qti-editor/commit/e45cce6d4c8402dc9829c4e92d63fbafd7f4e3b4) Thanks [@Marcelh1983](https://github.com/Marcelh1983)! - `qti-match-interaction` no longer deletes answer-key links when a source and a target choice share
  an identifier. Such items are not conformant (QTI wants a choice identifier unique within the item)
  but the XSD cannot catch them and they do get imported, typically tables numbered `1 2 3` by `1 2`.
  The correction pruning looked each identifier up in one map for both sets, so a shared identifier
  counted as missing from one of them and every link naming it was removed from `correct-response`.
  Labels and match-max limits for the published correction are now also taken from the source set
  only, so a target can no longer overwrite them. In drag-drop mode such a source is still painted as
  a drop zone (see docs/testing-findings.md).

- [#107](https://github.com/Citolab/qti-editor/pull/107) [`97d3a72`](https://github.com/Citolab/qti-editor/commit/97d3a72517c41ad9b6629eab4b57023d56e61650) Thanks [@Marcelh1983](https://github.com/Marcelh1983)! - Keep `qti-prompt`s whose only content is media. `removeEmptyPrompts` (compose) now also keeps a prompt holding only `audio` or `video`, and `stripEmptyPrompts` (the default roundtrip export transform) no longer drops a prompt holding only an `img`, `audio` or `video` — previously a picture-only prompt was lost on every roundtrip export.

- [#95](https://github.com/Citolab/qti-editor/pull/95) [`770dd87`](https://github.com/Citolab/qti-editor/commit/770dd87db27e28af015d5a0b27f4c89a19d0b132) Thanks [@Marcelh1983](https://github.com/Marcelh1983)! - `qti-rubric-block` keeps the author's `class` through a round trip, and no longer writes
  `class="qti-rubric-block"` on every block. The node used to replace whatever class the author had
  with that editor class, which also lost the qti-components placement tokens `qti-rubric-inline` and
  `qti-rubric-discretionary-placement`. Nothing selects the editor class (the editor's CSS and the
  qti-components theme both target the element), and it is dropped on import, so items saved by an
  earlier version come back without it.

- [#85](https://github.com/Citolab/qti-editor/pull/85) [`265e27c`](https://github.com/Citolab/qti-editor/commit/265e27c24e263877371e387029e1421c9e4407b3) Thanks [@Marcelh1983](https://github.com/Marcelh1983)! - `qti-text-entry-interaction` keeps `expected-length`, `pattern-mask`, `data-patternmask-message`,
  `format` and `base` through a load → save round trip, and `qti-extended-text-interaction` keeps
  `data-patternmask-message`, `format` and `base`. The node specs had no slot for them, so the first
  export dropped them. A newly inserted interaction writes none of them. The attributes panel now
  offers `expected-length`, `pattern-mask` and `data-patternmask-message` on a text entry, and the
  message on an extended text, so a mask can be changed along with the message that explains it.

- [#108](https://github.com/Citolab/qti-editor/pull/108) [`9740eb0`](https://github.com/Citolab/qti-editor/commit/9740eb0c097ee1845dee5d447a0265380ed5f3c9) Thanks [@Marcelh1983](https://github.com/Marcelh1983)! - A `qti-text-entry-interaction` without a correct response no longer exports scoring the author never
  wrote. The composer added the `map_response` template regardless, with no `qti-mapping` for it to
  map through, which is invalid QTI. Such a text entry now contributes no response processing, like
  an extended text: its declaration stays bare, and `SCORE` and `MAXSCORE` (from `score`) are still
  declared. In an item with other interactions, theirs is written out and the text entry adds nothing
  to it. A text entry with accepted answers exports `map_response` and its mapping as before.
- Updated dependencies [[`e7d4e61`](https://github.com/Citolab/qti-editor/commit/e7d4e6164df3410b2896e8fc4831af300b67d00b), [`8ab3ec0`](https://github.com/Citolab/qti-editor/commit/8ab3ec066aa2644072464ea11f6850ccbd41f33e), [`ec9234e`](https://github.com/Citolab/qti-editor/commit/ec9234e5f6a027b2db34d2154ff78daf1d039877), [`a15dec0`](https://github.com/Citolab/qti-editor/commit/a15dec002204fca46a4910119e555d868607f869), [`64f7bfd`](https://github.com/Citolab/qti-editor/commit/64f7bfdab3dcb391628f731b71c7b71c934eee00), [`f97dede`](https://github.com/Citolab/qti-editor/commit/f97dedeebc2cd4187602f56e5396d887d06e14b7), [`661a738`](https://github.com/Citolab/qti-editor/commit/661a73869ae5f7d26b6d792819e84227e30f2f73), [`d005a20`](https://github.com/Citolab/qti-editor/commit/d005a20a773540a886ddc91dd70fec86ff6652ad)]:
  - @citolab/prose-extensions@1.9.0

## 1.24.1

### Patch Changes

- Updated dependencies [[`919e693`](https://github.com/Citolab/qti-editor/commit/919e693e24fc17b5cae606c97354539d9d9d5e2f)]:
  - @citolab/prose-extensions@1.8.1

## 1.24.0

### Minor Changes

- [`523241c`](https://github.com/Citolab/qti-editor/commit/523241c7ce4d645a4c3cf03b31a7366b7ff806f4) Thanks [@denisebroekman](https://github.com/denisebroekman)! - Add an opt-in "opmaak wissen" (clear formatting) command and extension.
  
  `defineClearFormattingExtension()` registers a `clearFormatting` ProseKit command bound to `Mod-\`,
  built on `@citolab/prose-extensions`'s new `clearFormattingInRange`. Running it on a selection resets
  marks and block types back to plain paragraphs, splitting the selection around any interaction it
  spans so interaction subtrees are never touched — interaction nodes aren't reliably distinguishable
  from plain content by schema `group` alone.
  
  New API, all additive:
  
  - `clearFormatting()` — the underlying `Command`, exported from the new `@citolab/prose-qti/commands`
    entry point (cross-cutting editing commands that aren't per-interaction and aren't composition,
    which stays `core`'s scope).
  - `defineClearFormattingExtension()` from `@citolab/prose-qti/integration/interactions/prosekit` —
    deliberately not folded into `defineQtiExtension()`, same reasoning as the decorator extension:
    this is an authoring affordance, not something a read-only or player host needs.
  
  Existing hosts are unaffected unless they union the new extension in.

### Patch Changes

- Updated dependencies [[`523241c`](https://github.com/Citolab/qti-editor/commit/523241c7ce4d645a4c3cf03b31a7366b7ff806f4)]:
  - @citolab/prose-extensions@1.8.0

## 1.23.4

### Patch Changes

- Updated dependencies [[`dd4d078`](https://github.com/Citolab/qti-editor/commit/dd4d078350ef0b92b3720e367aad2fd24d725c37)]:
  - @citolab/prose-extensions@1.7.1

## 1.23.3

### Patch Changes

- [#73](https://github.com/Citolab/qti-editor/pull/73) [`3ebd0f5`](https://github.com/Citolab/qti-editor/commit/3ebd0f5ca9d11f980a0165a97a992add22fd7368) Thanks [@denisebroekman](https://github.com/denisebroekman)! - The `qti-inline-choice-interaction` dropdown could open positioned at the top-left corner of the
  viewport instead of below its trigger. The generic interaction decorator sets `anchor-name` as an
  inline style directly on an interaction's own element, for the floating action pill — and
  inline-choice needs that same property on that same element for its own dropdown popover. The
  decorator's inline style silently overwrote it, so the popover's `anchor()` references resolved to
  nothing.
  
  Every decorated interaction now gets a NodeView that wraps its own element in a bare `<div>`/`<span>`
  with no box of its own beyond the tag's default, and the decorator's `anchor-name` (and its
  "clicked into" wash class) land on that wrapper instead — the interaction's own use of the property,
  where it has one, is never touched.

## 1.23.2

### Patch Changes

- [#71](https://github.com/Citolab/qti-editor/pull/71) [`2d5a008`](https://github.com/Citolab/qti-editor/commit/2d5a0081b8f9b4131c28780d237791adfb7b8bee) Thanks [@denisebroekman](https://github.com/denisebroekman)! - Three editor-affordance fixes, bundled as one patch:
  
  **Gap-match selected/pending states.** Picking up a `qti-gap-text` choice and finding a gap to drop
  it in had no visual cue: the selected chip carried no styling at all, and the gaps it could go in
  only got a background so faint it read as decoration rather than an affordance. Both now use the
  accent color the theme already reserves for selection (`--qti-primary`): a solid outline on the
  picked chip, a dashed outline and tint on the gaps it can be dropped into. The same rule also covers
  the equivalent states on `qti-match-interaction` and `qti-associate-interaction`, which share the
  hook.
  
  **Choice interaction active margin.** The `+` that appends a new choice is anchored below the last
  one and sits outside document flow, so nothing reserved room for it — in a document with content
  right after a `qti-choice-interaction`, the `+` rendered on top of that content instead of below it.
  The interaction now gets extra bottom margin while the selection is inside it, sized to clear the
  `+`, and transitions in rather than shifting the layout abruptly.
  
  **Inline-choice menu uses a native popover.** `qti-inline-choice-interaction`'s dropdown was kept in
  normal document flow on purpose, so it could size the trigger to the widest option without
  measuring — but that meant it could still be clipped by a table, the editor's own card, or any other
  scrolling ancestor, not just the table case an earlier fix targeted. The menu now uses upstream's
  native popover, so it always renders above any clipping ancestor. Trigger width is measured via
  `MenuAutoSizeMixin` in its place, writing the result inside the element's own shadow root rather
  than onto the ProseMirror-managed host, which is what keeps this measurement from tripping the
  freeze the original in-flow layout was built to avoid.

## 1.23.1

### Patch Changes

- [#67](https://github.com/Citolab/qti-editor/pull/67) [`5596485`](https://github.com/Citolab/qti-editor/commit/55964853b6ced784933fbfa5e2a2707986b0de63) Thanks [@feyst](https://github.com/feyst)! - An image inside a `qti-simple-choice` or a `qti-prompt` survives the round trip. Both paragraph
  nodes were `text*`, so an authored `<img>` — a picture as the answer itself — was dropped on import
  and a pasted one was flattened to its `alt` text; `removeEmptyPrompts` then dropped a prompt whose
  only content was that picture, because it keyed emptiness on text alone. Content widened to
  `(text | image)*`, leaving the other inline nodes out.
  
  `qtiPromptParagraph` is shared, so select-point prompts can now hold an image too. Its two
  `querySelector('img')` lookups are scoped to `:scope > img`, as the live component already does, so
  a picture in the prompt is never mistaken for the select-point graphic.

- [`66c7d18`](https://github.com/Citolab/qti-editor/commit/66c7d18a1adac0f7a172ecf128801a31dd98d88c) Thanks [@denisebroekman](https://github.com/denisebroekman)! - An open `qti-inline-choice-interaction` menu inside a table cell was invisible, not just clipped
  at the edge — ProseMirror's table wrapper scrolls horizontally and the table itself clips for its
  own layout, and the menu is deliberately in-flow (it's what sizes the trigger), so both caught it
  in full.
  
  `InteractionPanel` now reflects its own open state as the transient `:state(open)` via
  `ElementInternals`, and a document-level rule lifts that table's overflow while the state is set.
  The interaction never learns a table is even possible, let alone which implementation — and any
  future panel-based interaction gets the same table safety for free, since the rule matches the
  state, not the tag.

## 1.23.0

### Minor Changes

- [`ad53f41`](https://github.com/Citolab/qti-editor/commit/ad53f41d5776cb73d8c5c6793f53f656d3841b3d) Thanks [@herrKlein](https://github.com/herrKlein)! - Choice interaction decorator: a click into the interaction paints a gray wash and shows the `+`
  and the action pill; typing or Escape hides them and only the next click brings them back. The
  hover tint, dashed per-choice outline and selection rings are removed, the `+` is anchored below
  the last choice instead of taking up space, icons use a neutral ink, and `editor-states.css` makes
  `qti-simple-choice` transparent in the editor. The exported assessment item now declares
  `xmlns:xsi` explicitly so Node-side serialization validates.

### Patch Changes

- [`d72becd`](https://github.com/Citolab/qti-editor/commit/d72becdfbdbed8c944182f2b1c49032ee14e80e7) Thanks [@herrKlein](https://github.com/herrKlein)! - Choice decorator: offer the remove (×) affordance on interactions without a `qti-prompt`. The
  decorator counted choices as `childCount - 1`, assuming a prompt that the schema makes optional, so
  promptless two-choice interactions showed no × at all.
- Updated dependencies [[`3fb7ccd`](https://github.com/Citolab/qti-editor/commit/3fb7ccd46432849f6a1c6a3e4bb99e7ea9a508c7)]:
  - @citolab/prose-extensions@1.7.0

## 1.22.0

### Minor Changes

- [#57](https://github.com/Citolab/qti-editor/pull/57) [`4a89995`](https://github.com/Citolab/qti-editor/commit/4a899954dd625b589fd70ecf1133ff8a89e46834) Thanks [@herrKlein](https://github.com/herrKlein)! - Add an opt-in choice interaction decorator providing editor affordances
  
  Choice interactions can now render editor-only decorations: a hover boundary
  around the interaction and its choices, plus add/remove buttons for choices.
  
  New API, all additive:
  
  - `decoratorPluginFactories` on `InteractionDescriptor` — an optional array of
    plugin factories held apart from `pluginFactories`, which every host installs
    unconditionally. Decorations are an opinion about how authoring should feel, so
    a read-only or player host must not receive them.
  - `listInteractionDecoratorPluginFactories()` and
    `listSelectedInteractionDecoratorPluginFactories()` to retrieve them.
  - `@citolab/prose-qti/decorations.css` — the decoration styling, exported as its
    own entry point and **not** included in `qti-prose.css`. A host that wants the
    affordances imports it explicitly.
  
  Existing hosts are unaffected: without importing the stylesheet and opting into
  the decorator factories, nothing changes.
