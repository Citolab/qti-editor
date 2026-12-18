# @citolab/prose-qti-node

## 2.0.0-next.0

### Major Changes

- [#123](https://github.com/Citolab/qti-editor/pull/123) [`dff912e`](https://github.com/Citolab/qti-editor/commit/dff912e60a85d590fe53e58a8b51dfd752e9ba7b) Thanks [@herrKlein](https://github.com/herrKlein)! - From 2.0, `@citolab/prose-qti`, `@citolab/prose-extensions` and `@citolab/prose-qti-node` share one version: every release moves all three to the same number. This package goes to 2.0.0 to join them; it has no breaking change of its own. Install the same version of each.

### Patch Changes

- [#123](https://github.com/Citolab/qti-editor/pull/123) [`dff912e`](https://github.com/Citolab/qti-editor/commit/dff912e60a85d590fe53e58a8b51dfd752e9ba7b) Thanks [@herrKlein](https://github.com/herrKlein)! - Rebundled with `@qti-components/transformers` 2.0.0-next.9 (qti-components 10). The conversion output is unchanged: all 17 regression items roundtrip through `qti3ToPm` → `pmToQti3` to the same XML as before.

## 1.2.0

### Minor Changes

- [#92](https://github.com/Citolab/qti-editor/pull/92) [`8ab3ec0`](https://github.com/Citolab/qti-editor/commit/8ab3ec066aa2644072464ea11f6850ccbd41f33e) Thanks [@Marcelh1983](https://github.com/Marcelh1983)! - The Node conversion keeps `class`, `id`, `lang`, `xml:lang` and `title` on item content, and exports `lang`
  and `xml:lang` each as the attribute it was imported as.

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

- [#87](https://github.com/Citolab/qti-editor/pull/87) [`661a738`](https://github.com/Citolab/qti-editor/commit/661a73869ae5f7d26b6d792819e84227e30f2f73) Thanks [@Marcelh1983](https://github.com/Marcelh1983)! - The Node conversion (`qti3ToPm` → `pmToQti3`) keeps a table's `<caption>` instead of dropping it and
  turning its text into an extra table row. Only the caption's plain text is kept.

### Patch Changes

- [#109](https://github.com/Citolab/qti-editor/pull/109) [`ec9234e`](https://github.com/Citolab/qti-editor/commit/ec9234e5f6a027b2db34d2154ff78daf1d039877) Thanks [@Marcelh1983](https://github.com/Marcelh1983)! - `alt=""` on an image now survives `qti3ToPm` → `pmToQti3`. The `createQtiSchema()` image node
  dropped an empty `alt` on export, and the select-point graphic dropped it on import, on export and
  in the composer. `alt=""` marks an image as decorative and the QTI 3.0 XSD requires `alt` on `img`,
  so those images were exported XSD-invalid. An image without `alt` is still exported without one;
  `alt=""` is not invented for it.

- [#108](https://github.com/Citolab/qti-editor/pull/108) [`9740eb0`](https://github.com/Citolab/qti-editor/commit/9740eb0c097ee1845dee5d447a0265380ed5f3c9) Thanks [@Marcelh1983](https://github.com/Marcelh1983)! - A `qti-text-entry-interaction` without a correct response no longer exports scoring the author never
  wrote. The composer added the `map_response` template regardless, with no `qti-mapping` for it to
  map through, which is invalid QTI. Such a text entry now contributes no response processing, like
  an extended text: its declaration stays bare, and `SCORE` and `MAXSCORE` (from `score`) are still
  declared. In an item with other interactions, theirs is written out and the text entry adds nothing
  to it. A text entry with accepted answers exports `map_response` and its mapping as before.
