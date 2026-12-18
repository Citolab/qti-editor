---
"@citolab/prose-qti": major
---

Move to qti-components 10 (`@citolab/qti-components` 10.0.0-next.92; `@qti-components/theme` 3, `base` 3, `interactions-core` 3 and the interactions on their `next` majors). These are prereleases, pinned exactly.

The editor's interaction previews now use theme 3's part and state names (qti-components `CONTRACT.md` §3), and only those: the 9.x names are gone, as they are in qti-components 10.0.

- states: `chip` (was `drag`) and `drop` (was `droppable`) on chips and drop targets;
- parts: the bank is `bank` (was `drags`), a placed chip is `chip` (was `drag`; a gap-match chip also `text`), its handle and text are forwarded as `chip-control` and `chip-label` (were `drag-control` and `drag-label`); the choices slot is `choices` (was `slot`); the tabular match grid has `columns`, `rows`, `cells`, `cell`, `column-header`, `row-header` (were `cols-wrap`, `rows-wrap`, `checkbox-grid`, `input-cell`, `c-header`, `r-header`); the inline-choice arrow is `icon` (was `dropdown-icon`).

A host stylesheet that selects the old names on these elements no longer matches; move it to the new ones (old → new as listed).

`core-css.css`'s editor state hooks (`editor-states.css`) are no longer in `@layer qti-components.overrides`, which theme 3 does not declare: they are unlayered, so they win over the theme whatever the load order.

Look: the previews take theme 3's look (less space around an item, rubric blocks as callouts, padded hottext boxes, the grip glyph). A gap-text placed as often as it may be now shows dimmed in the bank: the editor marks it `disabled`, which theme 3 paints and theme 2 did not. (The runtime marks such a chip `used`, which theme 3 shows as a hole.)
