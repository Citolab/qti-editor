# The main roadmap

What we build in qti-editor, in which order, and what is still to decide. Planned work lives here
and in the roadmaps it lists; GitHub issues only for bugs and outside requests (as in
qti-components' `plans/ROADMAP.md`). Updated 2026-12-18.

## TL;DR

**Now**

1. **An AI editor next to the manual one** ([roadmap-ai-editor.md](roadmap-ai-editor.md)), investigated
   first (A0): the AI can change all of an item's QTI, ProseMirror only what it models; an inspect
   preview where an author points at an element, annotates it, and the AI updates the item.
2. **Editor probes** ([roadmap-editor-probes.md](roadmap-editor-probes.md)): small stories, one per
   element or attribute, each with a real-event test, so we know what ProseMirror does with every
   piece of QTI. Start with the simple marks (P0 → P1). Every verdict goes into one deterministic
   manifest (`coverage.json`), from which a script generates the gap stylesheets (P2: what the
   schema drops, and what it keeps but an author cannot edit) and the coverage report (P3).

**Later**

- Unsupported content as a non-editable island (probes P4), once the probes show where it is
  needed. Decide first.
- The authoring UI for kept content ([authoring-ui-for-kept-content.md](authoring-ui-for-kept-content.md)),
  fed by the probes' coverage table (probes P3).

## Roadmaps

| Roadmap                                            | What                                                   | Status          |
| -------------------------------------------------- | ------------------------------------------------------ | --------------- |
| [roadmap-ai-editor.md](roadmap-ai-editor.md)       | AI edits all QTI; inspect preview with annotations      | todo (A0 next)  |
| [roadmap-editor-probes.md](roadmap-editor-probes.md) | Per-element stories and real-event tests; the gap view | todo (P0 next)  |

## Plans in this folder

Written before this roadmap, one per change. Their status is not checked yet: a plan that is done
moves to `archive/` (as in qti-components), one that is still wanted gets a line in the TL;DR.

- [01-attribute-panel-refactor.md](01-attribute-panel-refactor.md) — attribute panel onto the ancestor-walker model
- [align-drag-drop-affordances.md](align-drag-drop-affordances.md) — drag-drop affordances across four interactions
- [align-qti-components-drag-drop-markup.md](align-qti-components-drag-drop-markup.md) — drag-drop markup in qti-components
- [app-owned-schema-with-interaction-overrides.md](app-owned-schema-with-interaction-overrides.md) — app-owned schema, per-interaction overrides
- [authoring-ui-for-kept-content.md](authoring-ui-for-kept-content.md) — menus that create what the schema keeps
- [chip-removal-menu-and-order-context.md](chip-removal-menu-and-order-context.md) — chip removal menu, order in the correction context
- [choice-interaction-decorator.md](choice-interaction-decorator.md) — choice decorator into `prose-qti`
- [extract-qti-prosekit-app-to-coco.md](extract-qti-prosekit-app-to-coco.md) — app into QTI-Coco
- [hottext-style-slimming.md](hottext-style-slimming.md) — hottext styles, `customStateSet`
- [import-detect-editor-origin.md](import-detect-editor-origin.md) — editor origin on import
- [import-export-restructure.md](import-export-restructure.md) — import/export restructure
- [inline-choice-subgrid-autosize.md](inline-choice-subgrid-autosize.md) — inline-choice trigger sizing (applied)
- [nonqti-attributes-rename-and-subformat-doc.md](nonqti-attributes-rename-and-subformat-doc.md) — `nonQtiAttributes`, the subformat doc
- [pm-pure-roundtrip-story.md](pm-pure-roundtrip-story.md) — pure-ProseMirror roundtrip story
- [prose-qti-parse-rules-and-image-roundtrip.md](prose-qti-parse-rules-and-image-roundtrip.md) — three parse/roundtrip bugs
- [qti-attributes-kept-as-authored.md](qti-attributes-kept-as-authored.md) — attributes kept as authored
- [qti-components-match-tabular-shadow-styles-handshake.md](qti-components-match-tabular-shadow-styles-handshake.md) — tabular match, styles handshake
- [qti-components-match-tabular-slot-grid-mixin.md](qti-components-match-tabular-slot-grid-mixin.md) — tabular match, slot-grid mixin
- [qti-editor-match-interaction-merge.md](qti-editor-match-interaction-merge.md) — one mode-switching match element
- [qti-match-tabular-nodeview-refactor.md](qti-match-tabular-nodeview-refactor.md) — tabular match NodeView
- [qti-prosekit-fixed-header-trio.md](qti-prosekit-fixed-header-trio.md) — fixed header trio
- [qti-prosekit-item-toolbar-coco-parity.md](qti-prosekit-item-toolbar-coco-parity.md) — item toolbar, Coco parity
- [qti-rubric-block-element.md](qti-rubric-block-element.md) — standalone `qti-rubric-block`
- [qti3-item-import.md](qti3-item-import.md) — `qti3-item-import`
- [qti3-to-roundtrip-converter.md](qti3-to-roundtrip-converter.md) — in-repo QTI transformer
- [replace-prosekit-flatlist-with-prosemirror-schema-list.md](replace-prosekit-flatlist-with-prosemirror-schema-list.md) — `prosemirror-schema-list`
- [rubric-block-attribute.md](rubric-block-attribute.md) — `rubric-block` as a non-QTI attribute
- [runtime-score-regression.md](runtime-score-regression.md) — runtime scoring, kennisnet coverage
- [simplify-attributes-panel.md](simplify-attributes-panel.md) — attributes panel from `editableAttributes`
- [split-qti-item-and-test-export.md](split-qti-item-and-test-export.md) — item and test export apart
- [surface-silent-document-load-failures.md](surface-silent-document-load-failures.md) — load failures (complete through phase 7)
- [toolbar-export-buttons-and-divider-metadata.md](toolbar-export-buttons-and-divider-metadata.md) — two export buttons, divider metadata
- [toolbar-import-export-reorganize.md](toolbar-import-export-reorganize.md) — toolbar import/export
- [unify-non-qti-attribute-metadata.md](unify-non-qti-attribute-metadata.md) — one source for non-QTI attributes
