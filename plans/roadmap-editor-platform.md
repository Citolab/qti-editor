# Roadmap: the editor as a platform — core, host API, registry, examples

Written 2026-12-21 as a **draft for discussion**: a recommendation from an investigation of this
repository, ProseKit (0.21, `prosekit.dev`), qti-components (`next`), qti-player, qti-coco,
qti-construction, [Citolab/qti-editor-plugins](https://github.com/Citolab/qti-editor-plugins), and
a review of the attribute-keeping PRs (#85–#118). Nothing is decided beyond what is marked so.
Lane: almost all of it is `next` (2.0 is in pre-release, the moment for breaking changes).

## In one paragraph

Keep the principle — **plain ProseMirror + our interaction plugins + import/export = a QTI 3 item
editor** — and make it true for anyone: an open interaction registry, one attribute table per node,
warnings returned instead of logged. Put a **headless authoring layer** on top (panel, answer and
points, insert menu, readable scoring), framework-free and ProseKit-free. Deliver **UI the way
ProseKit does**: headless primitives plus copy-in components through a **shadcn registry**, which is
a delivery format, not React (ProseKit's registry covers React, Vue, Preact, Svelte and Solid; qti-coco
pulls ProseKit's items into a Lit app). Write the contract down the way qti-components does (typed
`qc-` events, hooks, a may/may-not table), use qti-editor-plugins' bundle contract for editor-only
extras, and prove it all with qti-player-style examples, one `index.html` per flavour. Stay an
**item** editor; the only multi-item thing is the linear document with `qc-item-divider`.

## ProseKit as the reference model

ProseKit solved the problem we have — one editor core, many frameworks, UI a host can own — and
our hosts already use its answer. We follow it where we can and diverge only where QTI requires.

| ProseKit | What it is | Ours today | Ours, proposed |
| --- | --- | --- | --- |
| `prosekit/core`, `prosekit/extensions/*` | `define*` extensions over ProseMirror | `@citolab/prose-qti` (plain PM) + `prose-extensions/prosekit` (`defineQtiExtension`, `defineBasicExtension`) | L1 stays plain PM; one `defineQtiEditor()` as the ProseKit adapter (ends three host copies) |
| `prosekit/pm/*` | re-exports of ProseMirror | we depend on `prosemirror-*` directly | unchanged: the core never depends on ProseKit |
| `prosekit/web/*` | **headless primitives as web components** (menu, popover, inline-popover, autocomplete, block-handle, table-handle, tooltip, resizable, drop-indicator) | our edit-mode affordances are Lit elements inside NodeViews (chip menus, selection menus, correction context) | L2 models are framework-free; L3 UI **reuses ProseKit's primitives** for menus, popovers, handles instead of building our own |
| `prosekit/{lit,react,vue,svelte,solid,preact}/*` | the same primitives wrapped per framework | — | we do not wrap per framework ourselves; registry items per framework use ProseKit's wrappers |
| shadcn registry `@prosekit/<framework>-example-*` (`https://prosekit.dev/r/{name}.json`) | copy-in, Tailwind-styled UI: toolbar, slash menu, inline menu, block handle, table handle, … | qti-coco uses it (`apps/qti-prosekit-item/components.json` → `@prosekit`); this repo **had** a shadcn-format registry of Lit components (attributes panel, friendly editors, insert menu: `pnpm dlx shadcn add citolab/qti-editor/qti-attributes-panel`), removed 2026-07-09 (d2757846) | a `@citolab` registry next to `@prosekit`, items per framework, built on L2 + ProseKit primitives (L3) |
| Tailwind 4 + `@egoist/tailwindcss-icons` + lucide | the styling of registry items | qti-coco: Tailwind 4 + daisyUI 5 + the same icons; construction: Tailwind 4 + shadcn new-york | the same stack for our items, tokens from qti-components (`--qc-*`) for anything QTI-rendered |
| `Priority`, `union`, `withPriority` | ordering of extensions | qti-editor-plugins' adapter uses `Priority.low` (D32) | the same rule for `defineQtiEditor()`: host extensions win |

**Where we stay apart from ProseKit, and why** (kept in `docs/prosekit-divergences.md`): the core is
plain ProseMirror, never a ProseKit dependency (as qti-editor-plugins' D0); lists are real `ul`/`ol`/`li`
(`prosemirror-schema-list`), not ProseKit's flat list; marks are named for the tag (`strong`, `em`,
the phrasing marks), not `bold`/`italic`; the image is ProseMirror's inline image with `alt`/size,
not ProseKit's. The rule stays: where ProseKit's variant does not serialise to QTI, take
ProseMirror's and extend it.

**Watch-outs:** ProseKit is 0.x and moves (coco vendored `@prosekit/ai` because 0.17 lacked an
export); pin one ProseKit range across this repo and the hosts. Some ProseKit-only behaviour from
the PRs has no plain-PM equivalent yet (#106 table delete, #118 bordered tables) and the MathML node
view exists only on the plain-PM path (#98): one list of these, closed or documented.

## What the investigation found

**The principle holds for us, not for a third party.**

- The interaction registry is closed (`core/interactions/composer.ts:21`). A host can add node specs
  and plugins, but its interaction gets no compose step, no `strippedAttributes`, no panel metadata.
  (qti-editor-plugins' D1 kept plugins out of interactions for that reason.)
- Plain ProseMirror needs ~190 lines to assemble (`apps/qti-example-editor/src/prosemirror-qti.ts`);
  there is no `qtiPlugins()`. `nodeAttrsSyncPlugin` is required but must be installed by the host,
  and a host that forgets it loses attribute edits silently (qti-editor-plugins' audit, D41).
- Compose warnings are typed and then only `console.warn`ed (`core/composer/index.ts:499`).
- Exports leak (`components/*/*` wildcards); hosts deep-import `…/convert-selection-to-choice.commands.js`
  and `components/shared/i18n`.

**Every host rebuilds the same things.** qti-coco (Lit + daisyUI + ProseKit registry), construction's
frontend (React + shadcn + ProseKit) and its studio each rebuild the descriptor → nodes/keymaps/plugins
assembly (three copies), an attributes panel (coco's unpublished `prose-qti-ui` — the code the old
registry shipped —, construction's `PropertiesPanel`, the example app's plugin), menus from
descriptors, and listen to undocumented events (`qti:node-settings:open`, attribute-patch,
`qti:editor:change`). construction also patches four package bugs that are fixed here since (it is
on prose-qti 1.24).

**Events have no convention**: `qti:x:y` next to kebab-case, 4 components augment
`HTMLElementEventMap`, editor elements reuse `qti-*` tag names. qti-components settled this:
`qc-<scope>-<word>`, past tense for notifications, verbs for requests, typed in `public-events.ts`.

**The attribute PRs kept a lot, in five different ways** (`qtiAttributes()`, `withGlobalAttrs`,
`defineNodeGlobalAttrs`, `defineTableClasses`, by hand), next to hand lists `strippedAttributes` and
`editableAttributes`. Kept-but-not-editable is common; booleans are free strings; the reconcilers
assume `match_correct`; #89/#92/#95 changed host-visible behaviour on `main`.

**Scoring loses data today**: map-response is hoisted and then dropped
([roadmap-scoring.md](roadmap-scoring.md) → What exists today).

## qti-editor-plugins: the extension contract we already have

[Citolab/qti-editor-plugins](https://github.com/Citolab/qti-editor-plugins) (`docs/plan.md`, D0–D59)
is a ready answer to half of L2 and should be the model, not a parallel invention:

- **Bundles**: `PluginBundle { id, plugins, authoringPlugins, actions, authoringActions,
  persistence }`, installed by `installPlugins(bundles, { authoring, keys, onWarning })` (plain PM)
  or `definePluginBundles()` (ProseKit, `Priority.low`).
- **Headless core, optional custom elements** (D7), **the host stores state** (`serialize`/`restore`,
  D5), **warnings through a callback** (D53), **keys as named actions** a host can rebind (D31, D46),
  **editor-only**: exported QTI is identical with or without them (D2), no schema (D26).
- First plugins: `anchoring` (ranges re-anchored by quote) and `marker`. Comments come next and reuse
  anchoring: that is the **comment model the AI editor needs** ([roadmap-ai-editor.md](roadmap-ai-editor.md)
  A3, Word-style comments). One anchoring, not two.

So: editor-only features (marker, comments, block select, AI review UI) are **bundles in
qti-editor-plugins**; QTI content (interactions, attributes, scoring) is **the core here**. The core
adopts the bundle conventions where they overlap — `onWarning` for compose warnings, `authoring` as
the read-only switch, `define*` naming for the ProseKit adapter, named actions for interaction keymaps.
And D41 lands here: what the core needs (`schema-gaps`, `clear-formatting`, `node-attrs-sync`) ships
with the core and is installed by `qtiPlugins()`.

## The recommendation, in layers

```text
 L3  UI, copy-in or drop-in  @citolab registry items (lit, react, vue, …) on ProseKit primitives
                             <qc-editor> drop-in (the "full" item, prebuilt)
 ───────────────────────────────────────────────────────────────────────────────────────────────
 L2  Headless authoring      panel model · answer & points model · insert model · readable scoring
                             host API: qc-editor-* events, hooks, scoring providers
                             editor-only extras as qti-editor-plugins bundles
 ───────────────────────────────────────────────────────────────────────────────────────────────
 L1  Core (plain PM)         schema · open interaction registry · attribute table per node
                             import/export returning warnings · response codec · qtiPlugins()
                             adapter: defineQtiEditor() for ProseKit
```

A ProseMirror purist uses L1 and keeps the principle. Coco uses L1 + L2 + Lit registry items.
construction uses L1 + L2 + React registry items. A host that wants an editor on a page uses
`<qc-editor>`.

### L1 — the core

1. **One attribute table per node**: QTI name, PM key, type (`string | integer | number | boolean |
   enum | token-list | response | mapping`), role (`kept` | `authoring` | `global`), `editable`,
   allowed values, constraint. Generates `attrs`, `parseDOM`/`toDOM`, `strippedAttributes`,
   `editableAttributes`, the panel field type and the reconcile bounds. Folds `qtiAttributes` and
   `withGlobalAttrs` together; deletes `defineTableClasses`; booleans become booleans.
2. **An open registry**: descriptors passed as one list to `createQtiSchema`, `qtiPlugins`, import and
   export, so a third-party interaction gets compose, stripping and a panel like ours. A guide
   "add your own interaction".
3. **`qtiPlugins(schema, options)`** for plain ProseMirror — keymaps (as named actions),
   plugins, decorations, MathML, `node-attrs-sync` — and **`defineQtiEditor()`** for ProseKit over
   the same list.
4. **Import/export return findings**: `{ doc, gaps, warnings }`, `{ xml, warnings }`, plus `onWarning`.
5. **Exports tightened** (`.`, `./elements`, `./register`, `./internal`, as qti-components); the deep
   imports hosts use get a real export first.
6. **The response codec** (escaping, `mapping`): [roadmap-scoring.md](roadmap-scoring.md) S2.

### L2 — headless authoring, and the host API

Data and commands, no framework, no ProseKit:

- **Panel model**: `getAttributeFields(node)` → grouped fields (content / behaviour / scoring) with
  type, value, allowed values, i18n key, validation. A friendly editor claims some fields; the rest
  still show. This is what gives **every** interaction a panel (today only choice, text-entry,
  extended-text and rubric have a friendly one, and it hides the rest).
- **Answer and points model** per interaction (below).
- **Insert model**: descriptors → `{ id, labelKey, icon, group, command }` for toolbar, slash and
  insert menus; fits ProseKit's `autocomplete`/`menu` primitives directly.
- **Readable scoring**: "Correct: B — 2 points; C: −1 point", for the panel, the AI editor's notice
  and authors used to Word.
- **The host API** ([host-api.md](host-api.md), draft), written like qti-components' `plans/host-api.md`:
  - a may/may-not table;
  - **events** `qc-editor-<word>`: notifications past tense (`qc-editor-changed`,
    `qc-editor-selection-changed`, `qc-editor-loaded`, `qc-editor-gaps-found`), requests as verbs
    (`qc-editor-open-settings`, `qc-editor-insert-image`); typed in `public-events.ts`; a test that
    fails on an undeclared `qc-` event;
  - **hooks** in qti-components' forms: `qc-editor-import` / `qc-editor-export` with `waitUntil`
    (host transforms, as construction's `roundtrip.ts`), a cancelable `qc-editor-insert`, and
    **scoring providers** ([roadmap-scoring.md](roadmap-scoring.md) S5);
  - stability: public within a major, renames only with a migration note.
- Editor-only elements leave the `qti-*` names (`dummy-drag`, edit wrappers) so they cannot collide
  with the player; the QTI tags the schema renders stay. Which ones: decide.

### Correct answer and points — the UX

- **Choose the answer in place**, as most interactions already do (click a choice or hottext, a match
  cell, drag to a gap). Finish it for the rest.
- **Points and penalties in the panel's Scoring group**, labelled with the option's text, not its
  identifier ("Paris — 2 points", "Lyon — −1 point"; pairs as "Netherlands → Amsterdam"). Default:
  one "points for a correct answer" field; "points per option" one click further, writing `mapping`.
- **Text-entry alternatives** as a list (answer, points); "capitals count" once per interaction.
- **No silent side effects**: marking a second correct choice flips `max-choices` today; make it an
  explicit "more than one answer" toggle.
- **Select-point** areas get a points field (always 1 today). Order, match, gap-match get the same
  Scoring group (construction gives them read-only).

### L3 — UI through a registry, and a drop-in

- **A `@citolab` shadcn registry**, the ProseKit way: `"registries": { "@citolab": "…/r/{name}.json" }`
  next to `@prosekit` in a host's `components.json`. Items **per framework**, starting with the two
  our hosts use: `lit` (coco) and `react` (construction). Vue/Svelte later, if a host asks.
  - Items: `qti-attributes-panel`, `qti-scoring-panel`, `qti-insert-menu`, `qti-answer-editors`,
    `qti-gap-notice`, `qti-custom-scoring-notice`, and an `qti-editor-full` example (toolbar,
    slash menu, panel, the lot), like `@prosekit/<framework>-example-full`.
  - Built on L2 for the data and on **ProseKit's primitives** for menus, popovers and handles, styled
    with Tailwind 4 + lucide like ProseKit's items; QTI rendering keeps `item.css` and `--qc-*` tokens.
  - Sources: the old Lit registry items (`prose-qti-ui`, still alive in coco) for `lit`;
    construction's `features/editor/visual` and `features/scoring` for `react`, app stores and
    strings replaced by props.
  - **Why the old registry went** (traced 2026-12-21 from git; no PR or plan states a reason, so
    the motive is inferred — ask Denise, who made both removal commits):
    1. 2026-05: `packages/prose-qti-ui` built as a shadcn-format registry of Lit + daisyUI items
       (attributes panel, choice / text-entry / extended-text editors, insert menu), documented on
       the site under "Using the Registry".
    2. 2026-06-23/29: the attributes UI moved from `prose-extensions` into `prose-qti-ui`
       (cbed0f5a), and the site was rewritten around the pure-ProseMirror boilerplate, dropping
       ProseKit and the framework guides (79e5a905). The registry items had `prosekit` as a
       **required** peer and imported it directly: they no longer fitted the story the docs told.
    3. 2026-07-09 (d2757846): the registry pages were removed and the registry demoted to "an
       in-house scaffolding tool, not a documented product surface"; its README: "not a
       separately supported external API".
    4. 2026-08-31 (3c4d5966): `prose-qti-ui` left with the ProseKit app, "retired outright" (the
       archived extraction plan); its only other copy lives on in qti-coco.

    So it was not rejected as an idea; it lost its place when the docs went pure-ProseMirror and its
    only consumer left. **What to do differently:** the items were the logic (attribute helpers,
    a patch event, the editor context all shipped inside them), tied to ProseKit and daisyUI, with
    no data layer under them, so they could not be a supported surface. With L2 underneath, an item
    is mostly markup over a supported model and the core stays pure ProseMirror; and with items per
    framework the registry no longer contradicts the "plain ProseMirror" docs, because it sits
    beside them as L3, the way `@prosekit` items sit beside `prosekit/core`.
  - Registry items are **source the host owns**: they are not part of the host API; the L2 models
    and events they call are.
- **`<qc-editor>` drop-in**: the `full` example, prebuilt as one custom element in its own package
  (e.g. `@citolab/qti-editor`), for hosts without a build pipeline or framework. `xml`/`src` in,
  `getXml()` out, `qc-editor-*` events. **Must do**: load and save an item, edit every interaction
  including answer and points, report what it could not keep. **Does not do**: storage, item banks,
  media, AI, packaging — host jobs, through events and hooks. Built on ProseKit (`prosekit/lit`),
  as coco is; the core underneath stays plain PM.
- **Templates** (`@heximal/templates`, Stampino's successor, as qti-components' `test-stamp`): only
  for `<qc-editor>`'s chrome, and only when a host asks. A host that wants more takes the registry
  item and owns the code — that is the shadcn answer to "design your own editor".

### Examples, the qti-player way

`apps/examples/` (replacing or absorbing `apps/qti-example-editor`): a shell `index.html` with an
iframe and a list, and one self-contained `examples/<flavour>/index.html` per flavour, **no shared
source**, each with an "about this example" dialog listing the host-API members, hooks and registry
items it uses, and its deviations. Browser tests open each page.

| Flavour | Shows |
| --- | --- |
| `prosemirror` | the principle in ~30 lines: schema, `qtiPlugins`, import, export |
| `prosekit` | `defineQtiEditor()` + `@prosekit` registry items |
| `lit-registry` | `@prosekit` + `@citolab` lit items (coco's stack) |
| `react-registry` | `@prosekit` + `@citolab` react items with shadcn (construction's stack; a Vite entry, it needs a build) |
| `drop-in` | `<qc-editor src="item.xml">` and two listeners |
| `linear` | one document, several items, `qc-item-divider`, export to N items |
| `custom-interaction` | registering a third-party interaction |
| `plugins` | qti-editor-plugins' marker via `installPlugins` / `definePluginBundles` |
| `scoring-provider` | a fake provider against the scoring API |

Each flavour doubles as the contract test of the layer it uses.

## Item editor, not an assessment editor

Decided 2026-12-21: this stays an **item** editor; an assessment editor is other tooling. The one
exception is the **linear document**: several items in one ProseMirror document, separated by a
divider, exported as separate items.

- Rename `qti-item-divider` → **`qc-item-divider`**: not a QTI element, and `qti-` belongs to 1EdTech.
  Small blast radius here (`core/composer/index.ts`, `item-export/pm-xml.ts:116`, README, comments,
  a JSON fixture); the node spec lives in the hosts (`qti-editor-full-assessment`, construction's
  `itemDividerExtension.ts`), so it is a migration note for them. `next`.
- Bring the divider **node** back into the core, minimal: an atom with `identifier` and `title` for
  the item after it; `splitDocument(doc) → items[]`, `joinItems(items[]) → doc`. Today the split
  ignores the divider's attributes and takes identifiers from a host-supplied context; that goes.
- **Not in the core**: sections, test parts, navigation, `qti-assessment-test`, packaging,
  construction's divider kinds (text / instruction / section / skip). A host's extra divider
  attributes ride along through the attribute table (role `kept`).

## Phases

| #  | Phase | Needs | Status |
| -- | ----- | ----- | ------ |
| E0 | Agree this direction; the host API draft: [host-api.md](host-api.md) | none | draft written |
| E1 | L1: attribute table, open registry, `qtiPlugins`/`defineQtiEditor`, returned warnings, exports | E0 | todo |
| E2 | Scoring S2/S3 on E1 (fixes today's map-response loss) | E1 | todo |
| E3 | L2: panel, answer/points, insert models; `qc-editor-*` events; hooks | E1 | todo |
| E4 | Examples, one `index.html` per flavour, as contract tests | E1 | todo |
| E5 | `@citolab` registry: lit and react items, `full` example | E3 | todo |
| E6 | `<qc-editor>` drop-in; the linear document with `qc-item-divider` | E5 | todo |

Quick wins that need none of this: retro-note #89/#92/#95 as behaviour changes; delete
`defineTableClasses`; fix the stale `package-builder` line in `AGENTS.md` and the
`components/item-divider` alias in `tsconfig.base.json`; tell construction its four patches are fixed
upstream; one pinned ProseKit range across repo and hosts.

## Open questions

- The drop-in as its own package (`@citolab/qti-editor`) or a subpath?
- Where the `@citolab` registry is served from (the site, like `prosekit.dev/r/`, or GitHub as before)?
- Which frameworks beyond lit and react, and who maintains them?
- Which editor elements leave the `qti-*` names, and is that worth the churn now?
- Do the core's interaction keymaps become qti-editor-plugins-style named actions, so hosts rebind
  them the same way?
- The multi-interaction scoring question from [roadmap-scoring.md](roadmap-scoring.md) S3.
