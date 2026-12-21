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

3. **Scoring, and the attributes we keep** ([roadmap-scoring.md](roadmap-scoring.md)): standard
   scoring (`match_correct`, `map_response`) generated from the interaction's attributes, never
   stored; `mapping` in the same codec as `correct-response`; anything else kept verbatim with
   `scoring="custom"`; richer scoring through an API a host implements (`qti-score-model` is the
   first provider and stays in its own repository). Kept attributes sorted into categories, item
   attributes prefixed on the item body.
4. **The editor as a platform** ([roadmap-editor-platform.md](roadmap-editor-platform.md), draft for
   discussion): keep "plain ProseMirror + our plugins + import/export" true for anyone (an open
   interaction registry, one attribute table per node, warnings returned); a headless authoring
   layer (panel, answer and points, insert menu) with a typed `qc-editor-*` host API; UI the ProseKit
   way, through a shadcn registry per framework; a `<qc-editor>` drop-in; one example `index.html`
   per flavour. An item editor; the linear document with `qc-item-divider` is the only multi-item
   part. Decide the direction first (E0).

**Later**

- Unsupported content as a non-editable island (probes P4), once the probes show where it is
  needed. Decide first.
- The authoring UI for kept content ([authoring-ui-for-kept-content.md](authoring-ui-for-kept-content.md)),
  fed by the probes' coverage table (probes P3), and limited to what Word's ribbon offers: the
  authors are people used to Word (`roadmap-ai-editor.md` → Who it is for).

## Roadmaps

| Roadmap                                            | What                                                   | Status          |
| -------------------------------------------------- | ------------------------------------------------------ | --------------- |
| [roadmap-ai-editor.md](roadmap-ai-editor.md)       | AI edits all QTI; inspect preview with annotations      | todo (A0 next)  |
| [roadmap-editor-probes.md](roadmap-editor-probes.md) | Per-element stories and real-event tests; the gap view | todo (P0 next)  |
| [roadmap-scoring.md](roadmap-scoring.md)           | Three scoring cases; categories of kept attributes      | todo (S0 next)  |
| [roadmap-editor-platform.md](roadmap-editor-platform.md) | Core, headless layer, host API, registry, drop-in, examples | draft (E0 next) |

## Plans in this folder

Written before this roadmap, one per change. Checked against the code and git history on
2026-12-18: four still hold open work, the other thirty are in [archive/](archive/), each with a
line at the top saying what became of it (done, done in another form, moved to
qti-editor-full-assessment, superseded or reversed).

| Plan | What is still open |
| --- | --- |
| [authoring-ui-for-kept-content.md](authoring-ui-for-kept-content.md) | All of it: no phase started, its five open questions unanswered |
| [qti-attributes-kept-as-authored.md](qti-attributes-kept-as-authored.md) | The PRs are merged; open: a pass-through bag for unknown attributes, and reporting lost attributes (`schema-gaps` reports elements only) |
| [qti-components-match-tabular-shadow-styles-handshake.md](qti-components-match-tabular-shadow-styles-handshake.md) | The shadow tree is upstream (#184); the editor still keeps its own copy of the tabular styles in `match-tabular.ts` instead of importing them |
| [surface-silent-document-load-failures.md](surface-silent-document-load-failures.md) | Phases 0–7 done; its "What is left" list: silent attribute loss, a corpus that checks loading not content, unmarked unrepresentable content, the hand-kept `TRANSPARENT_WRAPPER_TAGS` |

Small leftovers found in that check, for a later cleanup:

- `packages/prose-qti/src/qti3-item-import/roundtrip-extended-text/index.ts` still hoists
  `correct-response` onto the extended-text interaction, which its schema no longer reads; its
  comment points to the archived `rubric-block-attribute.md`.
- Stale comments: `apps/qti-example-editor/src/main.ts:13` ("per-name overrides") and
  `packages/prose-qti/src/item-export/pm-qti-item.ts:21` (`@qti-editor/qti-test-export`).
