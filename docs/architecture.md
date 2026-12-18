# QTI Editor Architecture

## Purpose

This document is the canonical architecture reference for this repository.

Its job is to keep the package structure stable as the codebase grows, especially when new code is scaffolded with AI. Before adding files, use this document to decide:

- whether the code belongs in `apps/*`
- whether it belongs in a reusable package
- which package layer owns it

If a generated change cannot be placed clearly using this document, stop and resolve the ownership question before writing more code.

## Core Rule

`apps/*` are examples, demos, the docs site and cross-package tests. **The main editor application
is no longer here** — it was extracted to its own repository (`qti-editor-full-assessment`) and
consumes these packages from npm. This repository is packages-first.

They are not the source of truth for reusable behavior, domain logic, editor primitives, or QTI composition logic.

When in doubt, prefer putting reusable logic in a package and letting the app consume it.

## Current Package Structure

```text
packages/
  prose-qti/           ← @citolab/prose-qti   (QTI core + interactions + integration)
  prose-qti-node/      ← @citolab/prose-qti-node  (Node-only re-bundle of prose-qti's conversion API)
  prose-extensions/    ← @citolab/prose-extensions  (generic ProseMirror/ProseKit extensions)

apps/
  qti-example-editor/  ← @qti-editor/example-editor  (raw ProseMirror example)
  site/                ← @qti-editor/site  (Astro documentation site)
  e2e/                 (end-to-end tests)
```

## Layer Ownership

### `packages/prose-qti` (`@citolab/prose-qti`)

The main QTI package. Contains all QTI-specific logic and the integration layer for ProseKit.

`src/interfaces/` owns:
- Shared TypeScript contracts with no runtime dependencies
- `InteractionDescriptor` — the registration unit every interaction implements
- `InteractionNodeSpecEntry` — node spec entries within a descriptor
- `NodeAttributePanelMetadata`, `AttributeFieldDefinition`, `AttributeFieldOption`, `AttributeFriendlyEditorDefinition` — unified attribute panel types
- Composer types: `InteractionComposerMetadata`, `InteractionComposerHandler`, `InteractionComposeResult`, `ResponseProcessingKind`, `ComposerWarning`

`src/components/*` owns (one directory per interaction type):
- ProseMirror node specs, insert commands, enter commands
- Node views and authoring behavior
- Per-interaction QTI compose handler and metadata
- Per-interaction attribute panel metadata
- A `descriptor.ts` exporting a single object that `satisfies InteractionDescriptor`

Interaction components: `choice`, `extended-text`, `gap-match`, `hottext`, `inline-choice`, `match`, `order`, `rubric-block`, `select-point`, `text-entry`, plus `shared/` for cross-interaction schemas and helpers.

`src/components/shared/context/correction-context.ts` publishes a per-interaction `@lit/context` (`correctionContext`) carrying the answer key (`CorrectionLink[]`) plus derived role/label/limit/pending lookups. The drag-drop interactions (gap-match, match, order) provide it on their host element and their children subscribe to paint their own `:state(selected)`/`:state(linked)`/`:state(pending)` and labels, instead of the interaction sweeping and repainting its children on every change. `src/components/shared/extensions/chip-menu.ts` and `selection-menu.ts` are the ProseKit plugins built on top of it: clicking a placed chip opens a small popover (labelled via i18n, not an icon) that re-dispatches `dummy-drag-remove`, and a plugin instance is safe to contribute once per interaction descriptor because activation events are deduped.

`src/components/shared/mixins/interaction-panel.ts`'s `InteractionPanel` is the shared base class for a dropdown/panel-style interaction: it tracks open/closed state and drives it from pointerdown, focusin, selectionchange and Escape, with each trigger gated behind an overridable `should...` hook so a subclass can opt out of one without reimplementing the rest. `inline-choice` is currently its only consumer. The base's default `shouldClosePanelOnOutsidePointerDown()` returns false while the host sits inside a ProseMirror surface (pinning the panel open there — a runtime host outside the editor still closes on outside click), but `qti-inline-choice-interaction` overrides it to always close on outside click, and on close blurs both itself and its shadow root's `delegatesFocus` active element in `onPanelOpenChanged` — without that, the trigger element keeps its focused styling after the click that closed the dropdown moves focus elsewhere. It still reflects open/closed through `ElementInternals.states` as `:state(open)`; `core-css/interaction-state-layout.css` uses that to force `overflow: visible` on a containing ProseMirror table while the dropdown is open, a table-specific fix that predates the dropdown moving to a native popover (below) and is superseded there for inline-choice's own clipping, since a top-layer popover cannot be clipped by an ancestor's `overflow` in the first place.

`qti-inline-choice-interaction` used to lay its dropdown out as an in-flow grid item — deliberately out of upstream's popover model — so the widest option could size the closed trigger without measuring. That traded away robustness against clipping: a ProseMirror table, the editor's own card, or any other scrolling ancestor could still cut the menu off, not only the table case the `:state(open)` rule above was built for. The component now mixes in `@qti-components/interactions-core`'s `MenuAutoSizeMixin` and renders `[part="menu"]` as a native `popover="manual"`, toggled via `showPopover()`/`hidePopover()` in `#syncPopover()` (called from `updated()` on `_panelOpen` changes) — the same layout model upstream uses, so the menu always renders in the top layer above any clipping ancestor. Trigger width is restored by `MenuAutoSizeMixin` measuring option rows and writing the result inside the element's own shadow root (never onto the ProseMirror-managed host), which is what keeps the measurement from tripping the freeze the old in-flow layout was built to avoid — see `#estimateOptimalWidth`'s history in `qti-inline-choice-interaction.ts` for that incident. Because the mixin measures a row by writing `style.width` on it and reading it back, and the real options are ProseMirror-managed light DOM where a style attribute the schema doesn't declare gets reconciled away (re-firing `slotchange`, re-triggering measurement, looping forever), `menuAutoSizeRows()` and `withMenuMeasurable()` are overridden to clone light-DOM rows into a throwaway `[part="measure-sandbox"]` in the shadow root instead of measuring them in place, discarding the clones once the mixin is done reading them.

`src/core/` owns:
- Descriptor registry: `listInteractionDescriptors()` — canonical list of all registered interactions
- Derived lookup helpers: `listInteractionSchemaNodeSpecs`, `listSelectedInteractionPluginFactories`, etc. Besides the descriptors' own specs and plugins these deliver the shared inline node the interactions' content names, `mathml` (spec and editor node view, from `@citolab/prose-extensions/mathml`), for every selection.
- XML composition engine, response declarations, identifier normalization
- Composer orchestration that drives per-interaction compose handlers via descriptors

`src/integration/` owns. `prosekit` is an optional peer dependency of this package, and `src/integration/index.ts` is reachable from the package root, so the barrel re-exports only the prosekit-free surfaces; the prosekit-dependent surfaces (`events`, `code`, `interactions/prosekit`) are published as their own subpaths and must be imported directly:
- `events` (subpath only, not re-exported from `./integration`) — `qtiEditorEventsExtension`, `onQtiContentChange`, `onQtiSelectionChange`
- `code` (subpath only, not re-exported from `./integration`) — `qtiCodePanelExtension`
- `item-context` (re-exported from `./integration`) — `itemContext`, `ItemContext`, `itemContextVariables`
- `save-xml` (re-exported from `./integration`) — `xmlFromNode`, `xmlToHTML`
- `save-qti-item` (re-exported from `./integration`) — `qtiItemFromProsemirror`
- `interactions/prosekit` (subpath only, not re-exported from `./integration`) — `defineQtiInteractionsExtension`, `defineQtiBaseNodesExtension` (the non-interaction item-body nodes `qtiLayoutDiv` and `qtiSharedStimulus`), `defineQtiExtension` (basic + interactions + base nodes), `defineQtiDecorationsExtension`, `defineClearFormattingExtension`, `registerQtiInteractionElements` (deprecated no-op kept for backwards compatibility)
- Shared document types: `QtiDocumentJson`, `QtiNodeJson` (re-exported from `./integration`)

`src/commands/` owns cross-cutting editing commands: QTI-aware, but not tied to any single
interaction and not part of composition/serialization (that stays in `core/`). `clearFormatting()`
(`@citolab/prose-qti/commands`) resets the current selection to plain paragraphs — every mark
stripped, headings/blockquotes/lists flattened — while leaving any spanned interaction (including
`qtiRubricBlock`) completely untouched: `collectSafeRanges` splits `[from, to]` into the maximal
sub-ranges that never contain an interaction node at any depth, since interaction nodes are not
reliably distinguishable from plain content by schema `group` alone (see the schema notes in
`create-qti-schema.ts`). The actual mark-stripping/flattening primitive is generic and lives in
`@citolab/prose-extensions/clear-formatting` (`clearFormattingInRange`) — this command is only the
QTI-aware wrapper that decides which ranges are safe to hand it.
`defineClearFormattingExtension()` (`interactions/prosekit`) wraps the command as a ProseKit
`clearFormatting` command bound to `Mod-\`. Like `defineQtiDecorationsExtension()`, it is
deliberately not folded into `defineQtiExtension()`: this is an authoring affordance, not something
a read-only or player host needs, so a host unions it in explicitly.

`src/item-export/`, `src/item-roundtrip/`, `src/qti3-item-import/` own QTI serialization and import transforms. `editorContext`/`qtiEditorContext` and multi-item/package-building support were moved out of this package and now live in the consuming application — this package's export surface is single-item only.

`src/core-css/core-css.css` — the mandatory stylesheet for rendering the editor's PM document, published as the `./core-css.css` subpath (`@citolab/prose-qti/core-css.css`). It is a compatibility entry point that `@import`s four split source files kept separate for review: `core-layout.css` (mandatory structural fixes — interaction backgrounds/spacing, the rubric-block boundary, the ProseKit placeholder fix), `editor-states.css` (editor-only `:state(...)` hooks for gaps, choices and the order interaction — `pending`, `selected` and `linked` are the states this package owns, since they are affordances the runtime has no reason to know about; `drag`, `checked` and `disabled` stay qti-theme's. `selected` (a picked-up drag source) and `pending` (a drop target, or the order interaction host, while a source is pending) both paint an outline plus a `--qti-primary`-tinted background — solid for `selected`, dashed for `pending` — so the two states of a gap-match/match/associate drag read as a single accent-color affordance; `linked` is still documented but deliberately left unpainted until a rule for it is reviewed), and `interaction-state-layout.css` (layout consequences of an interaction's own `:state(...)` — see the `InteractionPanel` paragraph below for its one current rule), and `editor-affordances.css` (editor-only boxes, scoped to `.ProseMirror`, for content with no visible box of its own — today the empty shared-stimulus placeholder, labelled from `--qti-edit-shared-stimulus-label`). Every app that renders the editor must import `core-css.css` alongside `@qti-components/theme`; nothing outside this package imports the four source files directly.

`src/qti-prose.css` — bundles `@qti-components/theme/item.css` then `core-css.css`, in that order, published as the `./qti-prose.css` subpath (`@citolab/prose-qti/qti-prose.css`). The order is load-bearing: a CSS cascade layer's position is fixed by its first mention, and `item.css` is what declares the whole layer order, so it must load first or `core-css.css` creates its override layer too early and silently loses the cascade. `@qti-components/theme` is a dependency of this package (via the catalog) specifically so this bundle resolves without the consumer declaring it. A host that only wants one stylesheet import (and never wants to know which `qti-components` build the editor is pinned to) imports this instead of the two files separately; a brand overlay still goes after it. Apps in this repo keep importing `@qti-components/theme` and `core-css.css` directly, since they already sit next to the catalog.

`src/transformers.ts` — re-exports all of `@qti-components/transformers` (`qtiTransformItem`, `qtiTransformTest`, …) under the `./transformers` subpath (`@citolab/prose-qti/transformers`), so a consuming host names only `@citolab/prose-qti` and never pins `@qti-components/transformers` itself.

`src/schema/` owns shared ProseMirror base-schema primitives for QTI hosts:
- `qtiBasicNodes` / `qtiBasicMarks` (`@citolab/prose-qti/schema`) are the canonical QTI-focused replacement for direct `prosemirror-schema-basic` usage in this repo.
- The `image` node in this module preserves `width` and `height` attributes on parse/serialize so QTI XML image dimensions survive import and roundtrip.
- Nothing is removed from the basic set. A `createQtiBasicNodes(...)` helper used to offer trimming and defaulted to dropping `blockquote`; it had no callers and its premise was wrong — QTI permits `blockquote`, `hr`, `pre` and `code` in an item body. A host wanting a narrower document builds its own `nodes` object.
- `qtiLayoutDivNodeSpec` (included in `qtiBasicNodes.qtiLayoutDiv`) models the author-written `<div class="qti-layout-row">`/`-colN` grid wrappers; `qtiLayoutDivLockPlugin` is the accompanying opt-in plugin that stops a transaction from adding or removing a wrapper by accident — a selection spanning a wrapper would otherwise delete structure the author has no command to rebuild. A host command that changes the layout on purpose (two hosts have a one-column / two-column switch) marks its transaction with `QTI_LAYOUT_DIV_UNLOCK_META`, and prosemirror-history's undo/redo pass too, so a host with a switch neither drops the lock nor forks it. Both used to live duplicated across the two host apps and moved here for the same reason `qtiBasicNodes` did — one definition instead of two that drift. Its content is `(paragraph | block)+` rather than `block+`, so the default type — the first admitted type with no required attributes, which ProseMirror uses to fill an emptied column and `prosemirror-gapcursor` uses to decide whether a position is reachable — is `paragraph`. Under `block+` it was whichever `block` node sorted first: `qtiItemDivider` (not a textblock, so two block interactions side by side in a `qti-layout-row` had no writable space between them), or, in a ProseKit host that registers the layout div after `defineQtiExtension()`, the layout div itself (filling a column created a column, until the stack overflowed). The spec still sets `allowGapCursor: true`, so reachability does not hang on the content expression.
- `qtiSharedStimulusNodeSpec` (included in `qtiBasicNodes.qtiSharedStimulus`, and in `defineQtiExtension()` via `defineQtiBaseNodesExtension()`) models the empty `<div class="qti-shared-stimulus" data-stimulus-idref="…">` slot the qti-components runtime loads an item's `qti-assessment-stimulus-ref` into — a qti-components/Cito convention, not QTI-spec vocabulary. An atom in `block`; its required `stimulusIdref` keeps it out of `defaultType`, so it is never chosen as a filler. Only an empty div matches: the attribute also appears on elements with content (Cito's `dep-dialogTrigger` around an image), which an atom would delete. `class`, `id` and any other `data-*` attribute are kept. Empty, it has no height, so `core-css.css` gives it an editor-only dashed, labelled box (`editor-affordances.css`).
- `paste-rescue.ts` (`qtiPasteRescuePlugin`, opt-in) fixes pasting two or more blocks into a slot that holds exactly one (`qtiSimpleChoice`, `qtiPrompt`, `qtiSimpleAssociableChoice`): left to ProseMirror's own fitter, that splits one interaction into two sharing a `responseIdentifier` rather than erroring, since `isolating: true` is not consulted for the frontier the fitter closes and reopens. The plugin runs in `transformPasted`, after `parseDOM` and after any semantic-paste plugin's `transformPastedHTML`, and asks the schema itself (`contentMatch.matchType`) whether the target already accepts more than one block rather than naming interactions, so a widened content model silently stops being rescued instead of needing to be un-special-cased. See `paste-rescue.browser.test.ts` for the fan-out (repeating slot) vs. join (non-repeating slot) cases.

### `packages/prose-qti-node` (`@citolab/prose-qti-node`)

Published package. Re-bundles `prose-qti`'s six Node conversion functions (`qti3ToPm`, `pmToQti3`, `htmlToPm`, `pmToHtml`, `validateHtml`, `schemaToJson`) and `createQtiSchema` for plain Node, with a manifest sized for that: `linkedom` plus three `prosemirror-*` packages as dependencies, `prosemirror-model`/`prosemirror-state`/`prosemirror-commands` as peers, and no `@qti-components/*` or `lit`. See [node-api.md](node-api.md).

Built by `scripts/bundle-node.mjs`, which esbuild-bundles `prose-qti`'s `dist/node/index.js` (not `src/`, since Lit's decorators do not survive a generic transpiler) with the ProseMirror packages kept external. Its `workspace:*` devDependency on `@citolab/prose-qti` is what orders `pnpm -r --sort` so that dist exists first.

Does not own conversion logic — that stays in `packages/prose-qti/src/node/`. This package only owns the bundling and the manifest split that keeps a Node-only consumer from installing the browser component graph.

### `packages/prose-extensions` (`@citolab/prose-extensions`)

Generic ProseMirror and ProseKit extensions with no QTI-specific logic. `prosekit` is an optional peer dependency (`peerDependenciesMeta.prosekit.optional: true`) — feature subpaths (e.g. `./block-select`, `./node-attrs-sync`) export only plain ProseMirror plugins and never import `prosekit`, so raw-ProseMirror consumers don't need it installed.

Owns:
- `src/prosemirror/block-select` — block selection plugin
- `src/prosemirror/node-attrs-sync` — node attribute synchronization
- `src/prosemirror/paste-semantic-html` — paste HTML handling
- `src/prosemirror/schema-gaps` — finds and preserves markup a schema cannot represent
- `src/prosemirror/mathml` (`mathmlNodeSpec`, `@citolab/prose-extensions/mathml`) — `<math>` as an
  inline atom holding the formula's MathML source, rebuilt in the MathML namespace whichever
  namespace the element arrives in, plus `createMathmlNodeViewPlugin()`, the editor-only node view
  (a MathML element has no `contentEditable`/`draggable`). Not in `defineBasicExtension()`:
  prose-qti delivers it through `listInteractionSchemaNodeSpecs()` (and the node view through
  `listInteractionPluginFactories()`), because the interactions' content expressions name it, and
  in `qtiBasicNodes` for `createQtiSchema()`.
- `src/prosemirror/clear-formatting` (`clearFormattingInRange`) — strips every mark and flattens
  wrapper/list/textblock structure back to plain paragraphs within a given range, mutating a
  `Transaction` in place. Knows nothing about QTI or interaction nodes; a caller that must leave
  some subtree untouched excludes it from the range(s) it passes in — see `@citolab/prose-qti`'s
  `clearFormatting()` command above for that split. Dissolving a wrapper or resetting a textblock is
  gated on the innermost text boundary it actually reaches, not its own opening/closing token —
  otherwise a selection no more generous than "click into this blockquote and select its line" would
  silently fail to dissolve it, since that selection shape never reaches past the wrapper's own
  delimiters.
- `src/prosemirror/html-schema` (the `./html-schema` subpath) — plain HTML content specs that both
  schema paths take, so `defineBasicExtension()` and prose-qti's `createQtiSchema()` keep the same
  markup. `withGlobalAttrs` / `withGlobalAttrsOn`: `class`, `id`, `lang`, `xml:lang` and `title` (the XSD's
  `BaseSequenceXBaseDType` group) on one list of node and mark types, `GLOBAL_ATTR_NODES` /
  `GLOBAL_ATTR_MARKS`; the ProseKit layer applies the same list with `defineNodeGlobalAttrs` /
  `defineMarkGlobalAttrs`. `spanMarkSpec`: a `<span>` with any of those four, one mark for all of
  them. `divNodeSpec` / `withDivParagraph`: a `<div>` of blocks with any of them as a `div` node, and a
  `<div>` of inline content as a paragraph written as a div; which custom elements are inline is the
  caller's (prose-qti passes `QTI_INLINE_ELEMENTS`). `createUniqueIdsPlugin`: clears an id an edit copied. `phrasingMarkSpecs`: one mark per QTI 3 phrasing element prosemirror-schema-basic lacks
  (`b`, `i`, `q`, `sub`, `sup`, `abbr`, …), named for its tag and in one nesting order for both
  schemas. `tableCaptionSpec`: a table's `<caption>` as a `caption` attribute on the table node
  rather than a child (prosemirror-tables reads every child of a table as a row). Plain text only;
  `schema-gaps` reports markup inside a caption.
- `src/prosemirror/prosekit-extensions.ts` — ProseKit extension wrappers (`blockSelectExtension`, `nodeAttrsSyncExtension`, `defineSemanticPasteExtension`) for the plugins above, published as the `./prosekit-extensions` subpath; importing from here requires the `prosekit` peer dependency
- `src/prosekit/` — ProseKit-specific wrappers for marks/lists (`defineEm`, `defineStrong`, `definePhrasingMarks`, `defineList`), the global attributes for ProseKit-owned types (`defineNodeGlobalAttrs`, `defineMarkGlobalAttrs`, `defineUniqueIds`), plus `defineBasicExtension()` — the shared QTI-shaped ProseKit base (doc/text/paragraph/heading/list/image/table nodes, `em`/`strong`/`code` and the phrasing marks, base keymap/commands/history/gap cursor, Backspace/Delete removing a fully selected table — `table-deletion.ts`, since prosemirror-tables only empties its cells — and `class` surviving load on a table/row/cell — `table-classes.ts`, since ProseKit's table nodes otherwise model no attributes besides cell spans) that every app's own `basic-extension.ts` composes on top of with its own additions (hard break, virtual selection, AI, etc.) rather than redefining the base itself. `table-borders.ts` builds on `table-classes.ts` to add QTI's `qti-bordered` class (QTI 3 shared vocabulary for table lines) as commands — `setTableBorders(on)`, `toggleTableBorders`, `insertBorderedTable(options)` — plus an `appendTransaction` plugin (`defineTableBorders()`) that keeps a bordered table's new rows/columns bordered, since prosemirror-tables creates new cells without the class. Four of the core nodes/marks (`doc`, `list`, the `em`/`strong` marks, `image`) are rebuilt rather than patched because ProseKit's own spec does not serialise to what QTI needs — see [prosekit-divergences.md](prosekit-divergences.md). `gap-cursor-paragraph.ts` (`defineGapCursorParagraph()`) is a fifth ProseKit correction, paired with `allowGapCursor: true` on a schema's `doc`/wrapper node specs rather than replacing a spec outright — see the same doc.

Does not own QTI composition logic, interaction-specific behavior, or app wiring.

The schema-version compatibility/migration pipeline (`compatibility`) and
local-storage doc persistence (`local-storage-doc-persistence-extension`)
used to live here but were moved into the editor application (now its own
repository, at `src/lib/compatibility` and
`src/extensions/local-storage-doc-persistence-extension`) — they're only
needed by the app that persists raw ProseMirror JSON, not by the public
extension surface. The `virtual-cursor` plugin was removed outright; it had
no consumers.

### `apps/*`

Owns:
- Runnable demos, the docs site, and cross-package tests
- Integration references
- App shell behavior (toolbars, panels, persistence wiring) *in the demos*

The full authoring application is not here; it lives in its own repository and consumes the
published packages.

Does not own reusable editor primitives, interaction behavior, or canonical composition logic.

`@citolab/prose-qti/integration/interactions/prosekit` ships `defineQtiInteractionsExtension()` and
`defineQtiExtension()`, covering every registered interaction — that is the default an app should
reach for. An app wanting a curated subset assembles its own extension from
`listInteractionSchemaNodeSpecs({ include })` and `listSelectedInteractionPluginFactories({ include })`.

## Package Dependency Flow

```
@citolab/prose-extensions   (generic ProseMirror/ProseKit extensions; no dependency on prose-qti)
         ↓
@citolab/prose-qti          (QTI + interfaces + integration; depends on @qti-components/* and prose-extensions)
         ↓
apps/*  +  external editor applications   (consume the published packages)

@citolab/prose-qti-node     (built from prose-qti's dist/node/ output at pack time; no
                              dependency on prose-extensions — consumed
                              directly by Node-only integrations, not by apps/*)
```

## Package Exports

`packages/prose-qti` and `packages/prose-extensions` are published to npm, so their `package.json` `exports` map (`main`, `types`, and every subpath) must resolve to built `dist/**` output, never raw `src/**/*.ts` — consumers do not compile this repo's TypeScript. Wildcard subpath entries (e.g. `"./components/choice/*": "./dist/components/choice/*"`) must map directly to the already-extensioned build output; do not append `.js`/`.d.ts` in the exports map yourself, since the glob match already includes the extension and doing so produces duplicate-extension paths that fail to resolve. Run each package's `build` script and spot-check `dist/` before changing its `exports` map.

`packages/prose-qti-node` is also published, but its rules differ: it has a single `.` export, an esbuild bundle of `prose-qti`'s `dist/node/index.js` (`scripts/bundle-node.mjs`), not a `tsc` mirror of `src/`. There is no subpath wildcard to keep in sync — only one entry point to rebuild whenever `prose-qti`'s node entry changes.

`packages/prose-qti`'s `sideEffects` array has the same dual-spelling requirement as `exports`, for the opposite reason: it must list both `./dist/components/**/register.js` (what a consumer's bundler tree-shakes) and `./src/components/**/register.ts` (what this workspace's own apps resolve to via `tsconfig` paths). A pattern naming only one spelling lets a bundler drop every `register` side-effect import against the other, which deletes the whole custom-element layer silently — no build error, the editor just renders unstyled `HTMLElement`s. `packages/prose-qti/src/side-effects.node.test.ts` asserts both patterns stay present and every module defining a custom element is still named `register`, which is the filename convention the patterns match on.

Cross-package dependencies within this repo (e.g. `prose-qti` depending on `prose-extensions`, for the `clear-formatting` command's underlying transform) use the pnpm `workspace:*` protocol rather than a pinned version — see [release-plan.md](release-plan.md#internal-package-dependencies).

## Placement Decision Rules

Use these rules before adding code.

### Rule 1: Is it reusable beyond one app?

- If no, it may belong in `apps/*`.
- If yes, it does not belong only in `apps/*`.

### Rule 2: Is it a shared contract, interface, or pure type?

- If yes, it belongs in `packages/prose-qti/src/interfaces/`.

Examples:
- `InteractionDescriptor`
- Attribute panel metadata types
- Composer types

### Rule 3: Is it generic editor behavior (not QTI-specific)?

- If yes, it belongs in `packages/prose-extensions/src/`.

Examples:
- Generic ProseMirror plugins
- Block selection
- Attribute syncing
- Schema compatibility migrations
- ProseKit wrappers for standard text extensions
- A mark/block-type reset over a plain range, with no notion of interaction nodes (`clear-formatting`)

### Rule 4: Is it QTI semantics, interaction behavior, or ProseKit assembly?

- If yes, it belongs in `packages/prose-qti/src/`.

Examples:
- XML composition
- Per-interaction compose handlers
- Response declaration generation
- Interaction node specs and commands
- Descriptor objects
- ProseKit integration surfaces (events, code panel, contexts)
- Cross-cutting editing commands that must skip over interaction subtrees (`src/commands/`, e.g. the `clearFormatting` command)

### Rule 5: Is it only needed to demonstrate usage?

- If yes, prefer Storybook stories first and `apps/*` only when a full integration shell is necessary.

## AI Scaffolding Rules

Before generating code, answer these questions explicitly:

1. Is this reusable package code or app example code?
2. If it is a shared type or contract, does it belong in `packages/prose-qti/src/interfaces/`?
3. If it is generic editor behavior, does it belong in `packages/prose-extensions/`?
4. If it is QTI-specific, does it belong in `packages/prose-qti/`?
5. If it is app code, why is it not reusable package code?

### What AI should not do

- Do not add reusable logic only in `apps/*`.
- Do not add QTI-specific logic in `packages/prose-extensions/`.
- Do not add generic ProseMirror behavior in `packages/prose-qti/src/integration/`.
- Do not duplicate type definitions that belong in `packages/prose-qti/src/interfaces/`.
- Do not create new top-level architecture buckets without updating this document first.

## The Descriptor Pattern

Every interaction component in `packages/prose-qti/src/components/*/` exports exactly one descriptor:

```ts
// packages/prose-qti/src/components/choice/descriptor.ts
export const choiceInteractionDescriptor = {
  tagName: 'qti-choice-interaction',
  nodeTypeName: 'qtiChoiceInteraction',
  nodeSpecs: [
    { name: 'qtiChoiceInteraction', spec: qtiChoiceInteractionNodeSpec },
    { name: 'qtiPrompt', spec: qtiPromptNodeSpec },
    // ...
  ],
  insertCommand: insertChoiceInteraction,
  keyboardShortcut: 'Mod-Shift-q',
  enterCommand: insertSimpleChoiceOnEnter,
  composerMetadata: choiceInteractionComposerMetadata,
  composerHandler: choiceComposerHandler,
  attributePanelMetadata: choiceNodeAttributePanelMetadataByNodeTypeName,
} satisfies InteractionDescriptor;
```

The `satisfies` operator validates the shape at compile time without widening the type.

Descriptors are registered in `packages/prose-qti/src/core/interactions/composer.ts`. After registration, they flow automatically to:

- `listInteractionDescriptors()` — usable by any consumer
- `listInteractionSchemaNodeSpecs()` — ProseKit node specs assembled from descriptors
- `getNodeAttributePanelMetadataByNodeTypeName()` — attribute panel metadata lookup
- The XML composer — compose handlers dispatched by tag name

Adding a new interaction means: write the component, export a descriptor, register it in core. No other files need updating.

Apps assemble the ProseKit extension by consuming descriptors:

```ts
// apps/*/src/extensions/qti-extension.ts
import { listInteractionDescriptors, listInteractionSchemaNodeSpecs } from '@citolab/prose-qti/core/interactions/composer';
import { defineKeymap, defineNodeSpec, definePlugin, union } from 'prosekit/core';

export function defineQtiInteractionsExtension(options?: { include?: string[] }): Extension {
  const descriptors = listInteractionDescriptors();
  const nodeSpecs = listInteractionSchemaNodeSpecs(options);
  // ... build keymap from descriptors, return union of extensions
}
```

### Editor decorations — opt-in, one per interaction

`decoratorPluginFactories` is a second, deliberately separate plugin field on the descriptor. It
carries the *authoring affordances* — the add/remove buttons and the node-action pill — while
`pluginFactories` carries the interaction's runtime behaviour.

For choice, the add button and the pill are gated on an `active` flag armed by a mouse click
(ProseMirror's `pointer` transaction meta) and cleared by `Escape` or any edit — not by caret
movement, so navigating with arrow keys while typing doesn't bring them back. The per-choice remove
button is unconditional and just relies on CSS `:hover`. See
`components/choice/extensions/choice-decorations.ts`.

The split exists because `pluginFactories` is installed unconditionally by every host
(`defineQtiInteractionsExtension()`), and a read-only or player host must not grow authoring
affordances. Hosts opt in through `defineQtiDecorationsExtension()` (ProseKit) or
`listInteractionDecoratorPluginFactories()` (plain ProseMirror), paired with the equally opt-in
`@citolab/prose-qti/decorations.css`.

### Clear formatting — opt-in editing command

`src/commands/clear-formatting.commands.ts` exports `clearFormatting(): Command` — a plain
`prosemirror-state` command, not tied to ProseKit. It resets the current selection back to plain
paragraphs (marks stripped, headings/blockquotes/lists collapsed) while leaving any interaction the
selection spans completely untouched: `collectSafeRanges` splits the selection into the maximal
sub-ranges that never contain, at any depth, a node whose type is a registered interaction
(`listInteractionDescriptors()`), and the actual mark/block-type reset for each safe sub-range is
delegated to `@citolab/prose-extensions/clear-formatting`'s `clearFormattingInRange` — a generic,
QTI-agnostic transform with no notion of interactions at all. Published as the
`@citolab/prose-qti/commands` subpath.

Like the decorations above, this is an authoring affordance a read-only or player host has no
reason to load, so it is deliberately **not** folded into `defineQtiInteractionsExtension()` or
`defineQtiExtension()`. `@citolab/prose-qti/integration/interactions/prosekit`'s
`defineClearFormattingExtension()` wraps it as a ProseKit extension (a `defineCommands({
clearFormatting })` entry plus a `Mod-\` keymap binding) for hosts that want it; a plain-ProseMirror
host binds `clearFormatting()` to its own keymap/toolbar entry directly instead.

Every interaction has a decorator, and almost all of that shape is shared. Two modules own it:

`components/shared/extensions/interaction-decorations.ts`'s `createInteractionDecoratorPlugin`
is the generic decorator — the "clicked into" wash and the node-action pill, nothing type-specific —
and a descriptor installs it directly via `decoratorPluginFactories` when that is all it needs. That
covers most interactions: order, match (both its flat and tabular node types), gap-match, hottext,
extended-text, inline-choice, select-point and text-entry all register it as-is. The module also
exports the activation state machine behind it — `applyDecoratorActivation`,
`handleDecoratorEscape`, `selectionInsideNode`, `QTI_ACTIVE_INTERACTION_CLASS` — so a decorator that
needs more than wash-and-pill builds on the same primitives instead of re-deriving them.

`createInteractionDecoratorPlugin` writes its `anchor-name` as an inline style via
`Decoration.node`, which lands on whatever DOM element the node reports as its NodeView's `dom` —
the interaction's own custom element, absent a NodeView. That collided with
`qti-inline-choice-interaction`, which needs `anchor-name` on that same element for its own
dropdown popover (above): the decorator's inline style always wins over a `:host` rule, so it
silently overwrote the popover's anchor and the dropdown lost its `anchor()` position. Every
decorated interaction now installs a NodeView from
`components/shared/extensions/interaction-anchor-node-view.ts`'s
`createAnchorWrapperNodeViewPlugin({ nodeTypeName, display })`, which wraps the interaction's own
`toDOM` output (rebuilt via `DOMSerializer.renderSpec`, so it stays byte-for-byte what the
default renderer would have produced) in a bare `<div>`/`<span>` — `display: 'inline'` for an
inline-group node so prose keeps flowing around it, `'block'` otherwise — with no box of its own
beyond the tag's default. The wrapper, not the interaction's element, becomes the node's `dom`, so
`anchor-name` and the "clicked into" wash class land there instead, and an interaction's own use of
that property is never touched. `choice`'s decorator (below) sets `anchor-name` directly on
`qti-choice-interaction`/`qti-simple-choice` without this wrapper — harmless only because neither
has an `anchor-name` use of its own today; give it the same wrapper if that changes.

`components/shared/extensions/node-decorations.ts` owns:

- the icon set and the button factory, so every affordance in every decorator is the same element
  with the same event handling
- the **node-action pill** and its four defaults — select, settings, copy, delete, as icon-only
  buttons. These are node-level operations that mean the same thing for every interaction, so no
  decorator should reimplement them. `select` puts a `NodeSelection` on the interaction, so the node
  itself becomes what Backspace, Ctrl-C and a drag act on — the operations the pill has no button
  for. `nodeActionsWidget({ pos, nodeTypeName, tagName, anchorName })` is the whole integration;
  pass `actions` to extend or replace the set.
- `QTI_OPEN_NODE_SETTINGS_EVENT` / `QtiOpenNodeSettingsDetail`, generic over
  `nodeTypeName` / `tagName`, so every decorator emits the same event and a host wires it once

**Why settings is an event and the others are not:** select, copy and delete are self-contained —
their correct behaviour follows from the node, the schema and the clipboard — so they do the work and
a host gets them for free. Settings has no default — what a properties UI *is* belongs to the host —
so the pill only reports that it was asked for. A host with no listener gets an inert settings
button and three that work.

**Copy is a real clipboard write**, via `view.serializeForClipboard`, not an insert-below: where a
copy belongs is the author's decision, and often it is another item entirely. The payload carries
ProseMirror's own `data-pm-slice` attribute, so a paste inside the editor reconstructs the node
faithfully and a paste elsewhere yields sensible HTML.

Before serialising, copy re-mints every identifier in the subtree (`remintIdentifiers`) and rewrites
references through the same mapping. That is a correctness requirement, not tidiness: two
interactions sharing one `responseIdentifier` bind to a single response variable at delivery, and an
un-remapped `correctResponse` would name the original's choices. **Known limitation:** two pastes of
one copy carry the same minted identifiers, so the second needs another copy. Fixing that properly
means re-minting on *paste*, which belongs with the paste rescue in `schema/paste-rescue.ts`.

What is left, when an interaction needs more than wash-and-pill, is only the add/remove semantics —
what "another one of these" is, and when one may be added or removed. Styling is shared too: the
`.qti-decoration*` classes and the `--qti-edit-*` custom properties in
`packages/prose-qti/src/core-css/decorations.css`, so the whole family retargets from a handful of
variables rather than by restating selectors.

Choice is the one interaction that needs it: its `×`/`+` affordances for individual choices
live in `components/choice/extensions/choice-decorations.ts`, whose
`createChoiceInteractionDecoratorPlugin` builds on `interaction-decorations.ts`'s shared activation
rule and active class rather than duplicating them. Follow it when the next interaction needs
per-node affordances beyond wash-and-pill, and add to the shared module rather than the interaction
if the next one needs something this one does not. Note that the per-choice widgets are emitted
*after* the node they decorate — CSS anchor positioning cannot anchor an element to its own ancestor
— and that anchor names are minted per document position, because duplicate names collapse every
anchored box onto the last one.

The choice decorator distinguishes two levels of "shown": the per-row remove (`×`) is always
rendered and only needs CSS `:hover` on its row; the add button and the node-action pill also
require the interaction to be *active*, a single boolean the plugin tracks in its own state —
armed by a click (ProseMirror's `pointer` transaction meta) and cleared by any document change or by
`Escape`, but deliberately not by ordinary selection changes, so moving the caret with the arrow
keys does not dismiss them. `buildDecorations` still recomputes on every doc/selection change; only
whether the add button and pill are eligible to appear depends on `active`.

The `+` widget is anchored below the last choice and, like every decoration, out of document flow, so nothing reserved space for it — in a document with content right after a `qti-choice-interaction`, the `+` painted on top of that content instead of clearing it. `core-css/decorations.css` gives `qti-choice-interaction.qti-interaction--active` extra `margin-bottom`, sized to clear the `+`'s own offset plus height, and transitions it so the layout doesn't shift abruptly the moment a choice is clicked into. Only `qti-choice-interaction` needs this: it is the only interaction whose generic wash-and-pill decorator also emits a trailing widget below the interaction itself.

## Storybook's Role

Primary documentation surface for:
- Isolated editor behavior
- Reusable UI states
- Regression fixtures
- Step-by-step editor assembly guidance

## Tests

Unit tests live next to package source. Integration tests cover cross-package contracts. App tests stay thin and cover only app shell behavior.

## Document Schema Versioning

The editor uses a single, monotonically increasing **schema version** for the ProseMirror document model. There is one source of truth:

```ts
// packages/prose-qti/src/interfaces/compatibility.ts (or compatibility.ts in interfaces)
export const CURRENT_SCHEMA_VERSION = 7;
```

### Where the version lives

- **Persisted JSON** — the version travels inside the document as a single top-level property: `{ "type": "doc", "schemaVersion": 7, ... }`. There is no separate storage envelope.
  - `stampSchemaVersion(doc)` adds the marker before writing.
  - `readPersistedDoc(value)` strips it, migrates, and reports what changed.
  - Never stamp a document before migrating it.
- **Roundtrip-QTI** — nowhere. The HTML/XML representation carries no version marker, and there is no HTML migration ladder to feed one to. There was, briefly: a `migrateHtmlFragment` pipeline whose single step renamed camelCase QTI attributes to hyphenated. It was removed on 2026-08-20 — nothing this editor ever exported was camelCase (every `toDOM` writes hyphenated, and no commit ever wrote otherwise), and its version detection could not work for an import anyway, since the caller has no way to know what wrote the file. Imported XML is normalised by the `qti3-item-import` transforms and checked against the schema by `findUnrepresentableElements` instead.

### The migration pipeline

Migrations live in the editor application's own repository, at `src/lib/compatibility/migrations/`, one file per transition, named `json-vN-to-vM.ts`. The chain is unbroken from 1 to `CURRENT_SCHEMA_VERSION`; `ladder.browser.test.ts` asserts that, because a gap would let a document at that version pass through untransformed.

| Step | Transition | What it does |
| --- | --- | --- |
| `json-v1-to-v2` | 1 → 2 | normalise legacy hyphenated attrs to camelCase |
| `json-v2-to-v3` | 2 → 3 | rename `correctResponse` → `rubricScoringBlock` on extended-text |
| `json-v3-to-v4` | 3 → 4 | lift `rubricScoringBlock` into a sibling `qtiRubricBlock` |
| `json-v4-to-v5` | 4 → 5 | flat prosekit list → prosemirror-schema-list (`bullet_list`/`ordered_list`) |
| `json-v5-to-v6` | 5 → 6 | `bold`/`italic` marks → `strong`/`em` |
| `json-v6-to-v7` | 6 → 7 | carry stored `image` width/height across the block → inline move |

To add a migration: bump `CURRENT_SCHEMA_VERSION`, add a `json-vN-to-vM.ts` file, register it in `compatibility/migrations/index.ts`, add a `schema/document-corpus/v<N>.json` fixture for the shape you left behind, and cover the new step's branches in `ladder.browser.test.ts`. Two suites, two questions: the corpus asks whether an old document still opens (real schema, frozen fixtures), the ladder test asks whether each step does what it says and reports what it did (no schema, hand-built shapes — a step's `warning` paths are unreachable from a single fixture).

### What an import cannot represent

An editor's schema models a subset of QTI, and importing markup it cannot hold must not come back as silence. **`@citolab/prose-extensions/schema-gaps`** is the layer for that case — in `prose-extensions` rather than `prose-qti` because it knows nothing about QTI: it takes a `Schema` and an `Element` and reports the difference.

- `findUnrepresentableElements` — what a schema cannot match in DOM it is about to parse, which is the only moment `DOMParser`'s silent unwrapping can be observed
- `TRANSPARENT_WRAPPER_TAGS` — the wrappers (`qti-content-body`, `thead`/`tbody`/`tfoot`/`colgroup`) whose children *are* the content, so a finding about one is true and worthless
- `withHostMessage` + `getMessage` — every sentence replaceable from outside; see [compatibility-messages.md](compatibility-messages.md)

Every import in it is `import type` — `prosemirror-model` included — so it has no runtime dependencies and no cross-package imports at all.

**The wrapper list names one QTI tag on purpose.** It was split for one release — HTML wrappers here, `qti-content-body` in `prose-qti` — and that was a mistake: it stranded a lone constant in `item-roundtrip`, a module about the transform pipeline that never used it, and made every call site import the scan from one package and the scan's argument from another. It is a list of tag-name strings; it creates no dependency and leaks no QTI concept into the API, and the concept it encodes is generic. One module owns the question.

The one piece of QTI gap knowledge that cannot move is the response-processing scan, which reads QTI response processing and produces the same `SchemaGapOutcome` for scoring the editor cannot model. The editor holds three models (`match_correct`, `map_response`, `map_response_point`) and QTI response processing is a general-purpose program, so an item scored any other way imports looking perfectly fine and is worth zero marks.

Reaching it needs `itemBodyAndGapsFromString` / `itemBodyAndGapsFromUrl` (`@citolab/prose-qti/item-roundtrip`), which return `{ itemBody, scoringGaps }`. It has to be an entry point of its own rather than something a caller assembles: the scan needs the whole `<qti-assessment-item>`, and `reduceToItemBody` has already discarded that root by the time `itemBodyFromString` returns — so the data is gone before any caller gets a value back. The scan itself stays internal; `runRoundtrip` hands it the item mid-pipeline, after the transforms (a transform that folded scoring onto an interaction has made it representable) and before the reduction.

The two outcomes stay separate because they answer to different inputs — one to the caller's schema, one to the editor's scoring models — and each import path spreads them into one `SchemaGapOutcome`, because the reader wants one notice. Both of `apps/qti-example-editor` and `qti-editor-full-assessment`'s two import doors do this.

This was written long before it was reachable: for several releases the scan had no caller and no test, because nothing could hand it a full item. `packages/prose-qti/src/item-roundtrip/scoring-gaps.browser.test.ts` covers it through the real pipeline for that reason — a test that called the scan directly would have passed against the version where nothing could reach it.

**It ships no notice.** Saying the news is the consumer's job, and the shape of that answer is theirs: the data to say it with is `SchemaGapOutcome.changes` — a `kind`, a `code`, the tag name, an excerpt of the author's own text. `apps/qti-example-editor/src/components/schema-gap-notice.ts` is one implementation (plain DOM, its own stylesheet); `qti-editor-full-assessment` renders the same data through React and i18next. The `dropped-content` regression story in `apps/e2e` therefore shows the loss in the document rather than a notice, and asserts what the scan reports against the data.

The module used to live in `prose-qti` and be called `schema-recovery`, and it used to be wider. `findSchemaViolation`, `salvageJsonDocument`, `resolveRecoverySites` and `createRecoveryMarkerPlugin` — the JSON-salvage path and the in-editor markers for it — were removed on 2026-09-08: no editor in this repo ever called them, and the one application that did dropped the feature rather than owning it. Nothing recovers anything now, hence the name. `plans/surface-silent-document-load-failures.md` is the historical record of that design, not a description of the code.

## Roundtrip-QTI Format

The **roundtrip-QTI** format is a lossless XML serialization of the editor's ProseMirror document. It is produced by `xmlFromNode` (`@citolab/prose-qti/integration/save-xml`) and consumed on import via `xmlToHTML` → `jsonFromHTML`. It is an interchange format for export/import and is fully round-trippable.

`lang` and `xml:lang` on content are two attributes, both legal in QTI 3, and stay two: the import (`importXmlAsHtml` in `components/shared/roundtrip-xml-to-pm.ts`) keeps `xml:lang` under that name instead of its local name `lang`, the schema holds them as `lang` and `xmlLang`, and the serializer writes `xmlLang` back in the XML namespace. Nothing translates one into the other. See [roundtrip-format.md](roundtrip-format.md#content-attributes).

## QTI Item Export / Import

`@citolab/prose-qti/item-export` and `@citolab/prose-qti/item-roundtrip/export` serialize the editor's ProseMirror tree to a single standard QTI 3.0 assessment item, and `@citolab/prose-qti/item-roundtrip/import` / `@citolab/prose-qti/qti3-item-import` read a QTI 3.0 item back. The output is interchange-friendly standard QTI with no `data-*` mirrors. There is currently no multi-item test/package-building surface in this package.

The non-QTI attribute set lives in each interaction's component directory within `packages/prose-qti/src/components/`.

## Verification Order

Run the narrowest useful check first:

1. Changed package typecheck
2. Affected package tests
3. Storybook story verification when UI or regressions are involved
4. App build if package behavior surfaces in app integration
5. Broader workspace typecheck only when multiple shared contracts moved

Typical commands:

- `pnpm --filter @citolab/prose-qti typecheck`
- `pnpm --filter @citolab/prose-extensions typecheck`
- `pnpm --filter @qti-editor/example-editor build`
- `pnpm -r --filter "./packages/**" run typecheck`
