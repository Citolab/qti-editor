# @citolab/prose-extensions

## 2.0.0-next.0

### Major Changes

- [#123](https://github.com/Citolab/qti-editor/pull/123) [`dff912e`](https://github.com/Citolab/qti-editor/commit/dff912e60a85d590fe53e58a8b51dfd752e9ba7b) Thanks [@herrKlein](https://github.com/herrKlein)! - From 2.0, `@citolab/prose-qti`, `@citolab/prose-extensions` and `@citolab/prose-qti-node` share one version: every release moves all three to the same number. This package goes to 2.0.0 to join them; it has no breaking change of its own. Install the same version of each.

## 1.9.0

### Minor Changes

- [#106](https://github.com/Citolab/qti-editor/pull/106) [`e7d4e61`](https://github.com/Citolab/qti-editor/commit/e7d4e6164df3410b2896e8fc4831af300b67d00b) Thanks [@Marcelh1983](https://github.com/Marcelh1983)! - Backspace or Delete on a cell selection that covers the whole table now deletes the table.
  prosemirror-tables only cleared the selected cells, so a fully selected table could be emptied but
  not removed. A partial selection still clears its cells. `defineBasicExtension()` includes it;
  hosts that compose their own base can add `defineTableDeletion()` (or bind
  `deleteSelectedTable`), both exported from `@citolab/prose-extensions/prosekit`.

- [#92](https://github.com/Citolab/qti-editor/pull/92) [`8ab3ec0`](https://github.com/Citolab/qti-editor/commit/8ab3ec066aa2644072464ea11f6850ccbd41f33e) Thanks [@Marcelh1983](https://github.com/Marcelh1983)! - Keep `class`, `id`, `lang`, `xml:lang` and `title` on item content. Before, all five were dropped on load, so
  `<p class="qti-align-center">` came back as a bare `<p>`, and a language set with `xml:lang` or
  `lang` was gone. An element without them serialises exactly as before.
  
  - `./html-schema`: `withGlobalAttrs(spec)` / `withGlobalAttrsOn(specs)` add the five attributes to
    plain ProseMirror specs, applied to one list of node and mark types (`GLOBAL_ATTR_NODES`,
    `GLOBAL_ATTR_MARKS`). `lang` and `xml:lang` are separate attributes, and each is written back as
    the attribute it was read from; `xml:lang` is written in the XML namespace.
  - `./html-schema`: a `span` mark for a `<span>` with any of the five, matched on those attributes,
    so a bare span is still unwrapped and still reported by `schema-gaps`. It is ranked outside every
    other content mark.
  - `./html-schema`: `createUniqueIdsPlugin()` clears an id that an edit copied (Enter in the middle
    of a block, a pasted copy), keeping it on the original. It only looks at nodes the edit created,
    so a loaded document with duplicate ids is left as it is.
  - `defineBasicExtension()` applies the same list (through `defineNodeGlobalAttrs` /
    `defineMarkGlobalAttrs`, which hosts can use for nodes of their own), the span mark and
    `defineUniqueIds()`. The phrasing marks carry the attributes too. `BasicExtension` includes them.
  - The semantic paste plugin drops every id and every class token of HTML pasted from outside, except
    the tokens its new `keepClass` option accepts (default: none; prose-qti's
    `qtiSemanticPasteOptions` keeps `qti-*`). HTML copied out of any ProseMirror editor is left alone.
    A host without the plugin gets ProseMirror's default paste, which now imports classes and ids.

- [#98](https://github.com/Citolab/qti-editor/pull/98) [`a15dec0`](https://github.com/Citolab/qti-editor/commit/a15dec002204fca46a4910119e555d868607f869) Thanks [@Marcelh1983](https://github.com/Marcelh1983)! - Keep MathML. The new `@citolab/prose-extensions/mathml` export has two parts:
  
  - `mathmlNodeSpec`: an inline atom that holds a `<math>` formula as its MathML source.
    - It renders as real MathML and is written back in the MathML namespace, with `xmlns` on `<math>`.
    - The XHTML inside an `annotation-xml` and the case of `definitionURL` are kept.
    - A malformed source is written as `<math><merror>…</merror></math>`.
    - The formula is not editable in the text; you change its source.
  - `createMathmlNodeViewPlugin()`: the editor-only node view. It wraps the formula in an uneditable,
    draggable `<span>`, because a MathML element has no `contentEditable` or `draggable` property.
  
  `defineBasicExtension()` is unchanged. A QTI editor gets the node from `@citolab/prose-qti`.
  
  `findUnrepresentableElements` changes in two ways:
  
  - It no longer looks inside an element the schema reads as a leaf node, because ProseMirror's
    parser does not look there either. Before, it reported every `<mi>` and `<mo>` in a formula as
    removed.
  - It now reports an inline leaf whose parent node cannot hold it, which the parser moves out of
    that parent (a formula in a `text*` node, say). The finding has the same `kind` and `code` as
    before; `data.movedOutOf` names the parent.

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

- [#87](https://github.com/Citolab/qti-editor/pull/87) [`661a738`](https://github.com/Citolab/qti-editor/commit/661a73869ae5f7d26b6d792819e84227e30f2f73) Thanks [@Marcelh1983](https://github.com/Marcelh1983)! - Keep a table's `<caption>`. It used to be dropped on load, with its text turned into a stray first
  row. The new `@citolab/prose-extensions/html-schema` subpath exports `tableCaptionSpec`, which stores
  it as a `caption` attribute on the table node and writes it back as the table's first child.
  `defineBasicExtension()` applies it to the ProseKit table. Only the caption's plain text is kept.
  An editor that renders tables through `columnResizing`'s `TableView` (ProseKit's `defineTable()`
  does) exports the caption but does not display it.
  
  `findUnrepresentableElements` (`schema-gaps`) now also reports the elements inside an element that
  an `ignore` parse rule skips, such as an `<em>` inside a caption.

- [#118](https://github.com/Citolab/qti-editor/pull/118) [`d005a20`](https://github.com/Citolab/qti-editor/commit/d005a20a773540a886ddc91dd70fec86ff6652ad) Thanks [@Marcelh1983](https://github.com/Marcelh1983)! - Tables keep their classes, and get commands for lines (`qti-bordered`, QTI 3 shared vocabulary).
  
  A `class` on a table, row or cell was dropped on load, so content an author marked `qti-bordered` lost its lines after any edit. `defineBasicExtension()` now keeps it (`defineTableClasses()`), and keeps a bordered table's new rows and columns bordered (`defineTableBorders()`). New commands, exported from `@citolab/prose-extensions/prosekit`: `setTableBorders(on)` and `toggleTableBorders` for the table the selection is in, and `insertBorderedTable(options)` for hosts that want new tables bordered by default. `insertTable` itself is unchanged. Hosts that compose their own base can add `defineTableClasses()` and `defineTableBorders()`.

### Patch Changes

- [#109](https://github.com/Citolab/qti-editor/pull/109) [`ec9234e`](https://github.com/Citolab/qti-editor/commit/ec9234e5f6a027b2db34d2154ff78daf1d039877) Thanks [@Marcelh1983](https://github.com/Marcelh1983)! - The ProseKit image node now keeps `alt=""`. Its parse rule read the attribute with `|| null`, so an
  empty `alt` became "no alt" and the image was exported without one. `alt=""` is how HTML and QTI
  mark an image as decorative, and the QTI 3.0 XSD requires `alt` on `img`, so every decorative image
  failed XSD validation after a round trip. An image without `alt` still has none: the editor does not
  invent `alt=""`, because that would claim the image is decorative.

- [#80](https://github.com/Citolab/qti-editor/pull/80) [`64f7bfd`](https://github.com/Citolab/qti-editor/commit/64f7bfdab3dcb391628f731b71c7b71c934eee00) Thanks [@Marcelh1983](https://github.com/Marcelh1983)! - Semantic paste: a Word line whose typed list marker sits in a span (`<p><span>– eerst …</span></p>`,
  `<p><span>1. …</span></p>`) made `makeHtmlSemantic` recurse without end, so the paste threw and
  inserted nothing — in practice any Word document with a dash or typed numbering. The typed marker is
  now stripped from the text also when it sits in, or is split over, inline elements.
  
  List detection now only looks at a `p`, or a `div` without block children. That also stops other
  elements that start with a marker from being turned into lists: a table cell (`<td>1. foo</td>` was
  replaced by an `ol`, breaking the table), a heading (`<h2>1. Inleiding</h2>`, and Word's numbered
  headings `<h1 style="mso-list:…">`, which stay headings without Word's number) and a quote
  (`<blockquote>– …</blockquote>` became a `ul`). A wrapper `div` such as Word's `WordSection1` is no
  longer folded into one list item together with all its paragraphs.

## 1.8.1

### Patch Changes

- [`919e693`](https://github.com/Citolab/qti-editor/commit/919e693e24fc17b5cae606c97354539d9d9d5e2f) Thanks [@denisebroekman](https://github.com/denisebroekman)! - `clearFormattingInRange` (from the new `clear-formatting` entry point) could silently no-op on the
  most ordinary selections: clicking into a heading, selecting its text, and clearing formatting left
  it as a heading instead of resetting it to a paragraph — likewise for a blockquote or list selected
  the normal way.
  
  The containment checks compared the selection against a block's own outer delimiter positions
  (`pos` / `pos + nodeSize`), but a real text selection — click + Shift+Home, triple-click, or the
  toolbar flow itself — always sits one position inside those delimiters. Fixed to compare against
  the block's actual reachable text boundary instead, recursing through any structural node (a
  blockquote's paragraph, a list-item's paragraph) sitting between the wrapper and its real content.

## 1.8.0

### Minor Changes

- [`523241c`](https://github.com/Citolab/qti-editor/commit/523241c7ce4d645a4c3cf03b31a7366b7ff806f4) Thanks [@denisebroekman](https://github.com/denisebroekman)! - New `@citolab/prose-extensions/clear-formatting` entry point: `clearFormattingInRange` strips every
  mark and flattens block structure (headings, blockquotes, lists — including nested ones) back to
  plain paragraphs within a given document range. Generic ProseMirror transform with no QTI knowledge;
  a wrapper only partially covered by the range is left in place rather than dissolved.

## 1.7.1

### Patch Changes

- [#75](https://github.com/Citolab/qti-editor/pull/75) [`dd4d078`](https://github.com/Citolab/qti-editor/commit/dd4d078350ef0b92b3720e367aad2fd24d725c37) Thanks [@denisebroekman](https://github.com/denisebroekman)! - Inserting a table filled every cell with a question (interaction) instead of a blank paragraph.
  ProseKit's table cell content expression is `block+`, and QTI interaction nodes are also
  `group: 'block'`, so when a new cell is auto-filled, `ContentMatch.defaultType` picked whichever
  `block`-group node sorts first — which was an interaction, not `paragraph`.
  
  Cells now accept `(paragraph | block)+`: the same content is admitted (paragraph was already in
  `block`, so interactions are still legal in a cell), but paragraph is named first and wins the
  fill, matching the same fix already applied to the empty document in `defineQtiDoc`.

## 1.7.0

### Minor Changes

- [`3fb7ccd`](https://github.com/Citolab/qti-editor/commit/3fb7ccd46432849f6a1c6a3e4bb99e7ea9a508c7) Thanks [@denisebroekman](https://github.com/denisebroekman)! - New `@citolab/prose-extensions/schema-gaps` entry point: `findUnrepresentableElements` reports what
  a schema will silently drop when parsing markup it cannot fully represent, since ProseMirror's
  `DOMParser` skips unmatched elements without any warning. Also exports `TRANSPARENT_WRAPPER_TAGS`,
  `withHostMessage`, and the `SchemaGap*` types. The package takes a `Schema` and an `Element` and
  reports the difference — rendering a notice from that data is left to the consumer.
