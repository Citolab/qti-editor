# Architecture overview — the editor as it is today

A picture-first companion to [architecture.md](architecture.md) (the canonical reference: placement
rules, the descriptor pattern, schema versioning). This page shows **how the pieces fit together
right now**, including the hosts that live in other repositories. Written 2026-12-21, on `next`
(2.0 pre-release, qti-components 10). Where the code and this page disagree, the code wins and this
page is wrong.

## 1. The big picture

Three layers: **hosts** build an editor, **our packages** turn QTI into ProseMirror and back, and
underneath sit **ProseMirror** and **qti-components**. ProseKit is an optional convenience layer some
hosts put between them.

```mermaid
flowchart TB
  subgraph hosts["Hosts (build the editor UI)"]
    direction LR
    example["apps/qti-example-editor<br/>plain ProseMirror, this repo"]
    coco["qti-coco<br/>Lit + ProseKit + Tailwind/daisyUI<br/>AI chat, prose-qti-ui"]
    construction["qti-construction<br/>React + shadcn + ProseKit<br/>scoring, PCI, item bank"]
    full["qti-editor-full-assessment<br/>ProseKit app, extracted 2026-08-31"]
    mcp["qti-roundtrip MCP server<br/>Node, no DOM"]
  end

  subgraph adapters["Assembly"]
    direction LR
    pm["plain ProseMirror<br/>EditorState + plugins, by hand"]
    pk["ProseKit<br/>defineQtiExtension · defineBasicExtension"]
  end

  subgraph ours["Our packages (this repo)"]
    direction LR
    qti["@citolab/prose-qti<br/>schema · interactions · import · export"]
    ext["@citolab/prose-extensions<br/>HTML schema · paste · schema-gaps · ProseKit basics"]
    node["@citolab/prose-qti-node<br/>the same pipeline on linkedom"]
  end

  plugins["Citolab/qti-editor-plugins<br/>editor-only bundles: marker, anchoring<br/>(scaffolded)"]

  subgraph base["Foundations"]
    direction LR
    prosemirror["ProseMirror<br/>model · state · view · tables · schema-list"]
    prosekitlib["ProseKit 0.21<br/>core · extensions · UI primitives"]
    qc["qti-components 10<br/>interaction base classes · transformers · item.css"]
  end

  example --> pm
  coco --> pk
  construction --> pk
  full --> pk
  mcp --> node
  pm --> qti
  pk --> qti
  pk --> ext
  pm --> ext
  qti --> ext
  node --> qti
  qti --> prosemirror
  qti --> qc
  ext --> prosemirror
  pk --> prosekitlib
  prosekitlib --> prosemirror
  plugins -. "installPlugins / definePluginBundles" .-> pm
  plugins -.-> pk
```

**The principle:** a host that knows ProseMirror takes our schema, our interaction plugins and our
import/export, and has a QTI 3 item editor. ProseKit is never required by the core; the ProseKit
pieces sit in their own subpaths (`prose-extensions/prosekit`, `prose-qti/integration/*`).

## 2. The packages and what is in them

```mermaid
flowchart LR
  subgraph qti["@citolab/prose-qti"]
    direction TB
    schema["schema/<br/>createQtiSchema · qtiBasicNodes/Marks<br/>layout-div · paste-rescue · schema-to-json"]
    components["components/INTERACTION/<br/>descriptor · node specs · Lit edit elements<br/>commands · decorations · composer metadata"]
    registry["core/interactions/composer<br/>the descriptor registry (closed list)"]
    importer["item-roundtrip/import<br/>+ qti3-item-import transforms"]
    exporter["item-export · item-roundtrip/export<br/>core/composer: declarations, scoring"]
    integration["integration/*<br/>ProseKit: events, interactions, save"]
    css["core-css.css · decorations.css<br/>qti-prose.css"]
  end

  subgraph ext["@citolab/prose-extensions"]
    direction TB
    html["prosemirror/html-schema<br/>global attrs · phrasing marks · tables · caption"]
    gaps["prosemirror/schema-gaps<br/>what the schema could not keep"]
    paste["prosemirror/paste-semantic-html<br/>Word, Google Docs, web"]
    misc["block-select · node-attrs-sync<br/>clear-formatting · mathml"]
    pkbasic["prosekit/<br/>basic · list · strong-em · phrasing-marks<br/>global-attrs · table borders/classes/deletion"]
  end

  nodepkg["@citolab/prose-qti-node<br/>qti3ToPm · pmToQti3 · htmlToPm<br/>pmToHtml · validateHtml · schemaToJson"]

  components --> registry
  registry --> schema
  registry --> exporter
  importer --> gaps
  schema --> html
  integration --> pkbasic
  nodepkg --> importer
  nodepkg --> exporter
```

| Package | Role | Depends on |
| --- | --- | --- |
| `@citolab/prose-qti` | QTI semantics: the schema, nine interactions plus rubric block, import, export, scoring | `prose-extensions`, `@qti-components/*` (base, interactions-core, each interaction, theme, transformers), `prosemirror-schema-basic/-list`, `prosemirror-tables`; peers `prosemirror-*`, `lit`, `prosekit` (only for `integration/*`) |
| `@citolab/prose-extensions` | Generic editor behaviour, not QTI-specific: HTML schema pieces, paste, gap reporting, ProseKit basics | `lit`; peers `prosemirror-*`, `prosekit` (only for `prosekit/*`) |
| `@citolab/prose-qti-node` | The same import/export in Node, DOM from `linkedom`; used by the MCP server and tests | `linkedom`, `prosemirror-*` |

Apps in this repo: `apps/qti-example-editor` (the reference host, plain ProseMirror),
`apps/e2e` (Storybook stories + browser tests with real events, runtime scoring in an iframe
harness), `apps/site` (Astro docs).

## 3. Two ways to assemble: plain ProseMirror and ProseKit

Both build the **same document**: interaction node specs are shared; the basic nodes and marks come
from two places that are kept equivalent.

```mermaid
flowchart LR
  subgraph shared["Shared by both"]
    ispecs["interaction node specs<br/>from each descriptor"]
    htmlspecs["prose-extensions/html-schema<br/>global attrs, phrasing marks, caption"]
  end
  subgraph plain["Plain ProseMirror"]
    create["createQtiSchema()<br/>qtiBasicNodes + qtiBasicMarks<br/>prosemirror-schema-basic + -list"]
    pmplugins["host wires: descriptor keymaps,<br/>pluginFactories, decorators,<br/>MathML node view, node-attrs-sync"]
  end
  subgraph kit["ProseKit"]
    defbasic["defineBasicExtension()<br/>our list, strong/em, phrasing marks,<br/>image, tables"]
    defqti["defineQtiExtension()<br/>defineQtiInteractionsExtension()"]
  end
  ispecs --> create
  ispecs --> defqti
  htmlspecs --> create
  htmlspecs --> defbasic
```

**Where we diverge from ProseKit** ([prosekit-divergences.md](prosekit-divergences.md)): where
ProseKit's version does not serialise to QTI, we take ProseMirror's and extend it.

| Topic | ProseKit ships | We use | Why |
| --- | --- | --- | --- |
| **Lists** | one **flat list** node (`prosemirror-flat-list`): `<div class="prosemirror-flat-list" data-list-kind>` | `prosemirror-schema-list`: real `ul` / `ol` / `li`, nestable (`prose-extensions/prosekit/list.ts`) | QTI content is `ul`/`ol`/`li`, and `item.css` styles those tags; divs neither style nor round-trip |
| Bold / italic | marks `bold`, `italic` | `strong`, `em` (`strong-em.ts`) | named for the tag, so the schema speaks QTI |
| sub / sup and other phrasing | `subscript`/`superscript` that exclude each other; nothing for `abbr`, `q`, `kbd`, … | one mark per QTI phrasing element (`phrasing-marks.ts`) | `<sub><sup>` must survive; every QTI phrasing element needs a home |
| Image | ProseKit's image | ProseMirror-style inline image with `alt`, `title`, `width`, `height` | `img` must sit inside a block in QTI; `alt` must survive |
| Gap cursor | ProseKit's | `gap-cursor-paragraph.ts` | a paragraph, not nothing, next to an interaction |

Behaviour that exists on **one path only** today: table delete on full selection (#106) and bordered
tables (#118) are ProseKit-only; the MathML node view is registered on the plain-PM path only (#98).

## 4. Anatomy of an interaction

Each interaction is a folder `components/<interaction>/` that exports one **descriptor**. The
descriptor is the whole contract between the interaction and everything else.

```mermaid
flowchart TB
  d["InteractionDescriptor<br/>tagName · nodeTypeName"]
  d --> specs["nodeSpecs<br/>parseDOM / toDOM,<br/>attrs incl. correct-response, score"]
  d --> el["Lit edit element<br/>e.g. QtiChoiceInteractionEdit<br/>extends qti-components' ChoiceInteractionBase"]
  d --> cmds["insertCommand · enterCommand<br/>backspaceCommand · keyboardShortcut"]
  d --> pf["pluginFactories<br/>selection, chip menus, correct-answer clicks"]
  d --> dec["decoratorPluginFactories<br/>opt-in edit-mode chrome, decorations.css"]
  d --> meta["composerMetadata<br/>strippedAttributes · responseProcessing kind"]
  d --> handler["composerHandler.compose()<br/>element → response declaration + warnings"]
  d --> panel["attributePanelMetadata<br/>editableAttributes · friendlyEditors"]
  registry["core/interactions/composer<br/>registeredDescriptors: a fixed array"] --> d
```

- The editor renders the **real runtime look**: each edit element subclasses the qti-components base
  class for that interaction and adds edit-mode affordances (AGENTS.md: editor-only UI lives in
  popovers and decorations).
- The registry is a **closed array**: a third-party interaction can add node specs and plugins, but
  gets no compose step, no stripped attributes and no panel metadata.

## 5. Import: QTI 3 XML → ProseMirror

```mermaid
flowchart TB
  xml["QTI 3 item XML<br/>qti-assessment-item"]
  xml --> t["qtiTransformItem().parse / .load<br/>@qti-components/transformers"]
  t --> rp["findUnrepresentableResponseProcessing<br/>on the FULL item: scoring the editor cannot model"]
  t --> rt["roundtrip transforms (qti3-item-import)<br/>hoist correct-response, score, case-sensitive,<br/>response-mapping, area-mappings onto interactions;<br/>per type: choice, text-entry, match, gap-match, order, …;<br/>roundtripItemBody: identifier, title onto qti-item-body"]
  rt --> reduce["reduceToItemBody<br/>qti-item-body becomes the root;<br/>declarations and response processing dropped"]
  reduce --> gapscan["findUnrepresentableElements<br/>prose-extensions/schema-gaps"]
  reduce --> parse["parseItemBody<br/>ProseMirror DOMParser with the schema's parseDOM"]
  parse --> doc["ProseMirror document"]
  rp --> notice["SchemaGapOutcome<br/>for the host's notice"]
  gapscan --> notice
```

- The **roundtrip item-body** is the format in between: QTI's item body with the authoring state as
  canonical, unprefixed attributes on each interaction ([roundtrip-format.md](roundtrip-format.md)).
- `DOMParser` silently drops what the schema cannot match. `schema-gaps` exists to report it; the
  **host** renders the notice.
- **Known loss today:** `response-mapping` and `response-processing` are hoisted, but no node spec
  declares them, so the parse drops them: mapping-scored items lose their penalties and alternatives
  ([plans/roadmap-scoring.md](../plans/roadmap-scoring.md)).

## 6. Export: ProseMirror → QTI 3 XML

```mermaid
flowchart TB
  doc["ProseMirror document"]
  doc --> ser["DOMSerializer<br/>the schema's toDOM"]
  ser --> body["roundtrip item-body<br/>interactions carry correct-response, score, …"]
  body --> compose["per interaction: composerHandler.compose()<br/>normalise the element, strip strippedAttributes,<br/>build qti-response-declaration"]
  compose --> build["buildSingleAssessmentItemXml<br/>declarations · SCORE / MAXSCORE outcomes ·<br/>response processing: one interaction → template,<br/>several → inline rules that sum"]
  build --> fmt["formatXml"]
  fmt --> out["QTI 3 item XML"]
  compose -. "warnings: console.warn only" .-> console["(not returned to the host)"]
  body -. "qti-item-divider → hr,<br/>or split into several items" .-> build
```

- Exported QTI is **standard**: no `data-*` mirrors, no editor markers. Authoring attributes exist only
  in the roundtrip item-body and are turned into declarations here.
- Scoring today: choice, inline-choice, hottext, order, match, gap-match → `match_correct` with
  `score`; text-entry → `map_response` from its accepted answers; select-point → `map_response_point`
  from `area-mappings`; extended-text → none.
- Multi-item: `core/composer` can split a body at `qti-item-divider` into several items; the divider
  **node** itself lives in the hosts (moved out 2026-06-23), and the test/package export moved out
  with the app.

## 7. A live editor: plugins and events

```mermaid
flowchart LR
  subgraph view["EditorView"]
    nv["Lit edit elements<br/>inside the document"]
  end
  nv -- "qti-prosemirror-node-attrs-change" --> sync["nodeAttrsSyncPlugin<br/>(host must install it)"]
  sync --> tr["transaction:<br/>setNodeMarkup"]
  nv -- "qti:node-settings:open" --> host["host: attributes panel"]
  host -- "attribute patch" --> tr
  tr --> state["EditorState"]
  state -- "qti:editor:change<br/>qti:content:change<br/>qti:selection:change" --> hostlisten["host listeners<br/>(ProseKit events extension)"]
  paste["paste-semantic-html<br/>+ paste-rescue"] --> tr
  other["block-select · unique ids ·<br/>clear-formatting · history · tables"] --> tr
```

- Interaction elements talk to ProseMirror through DOM events; `nodeAttrsSyncPlugin` turns them into
  transactions. A host that forgets to install it loses attribute edits silently.
- Event names mix `qti:x:y` and kebab-case and are not one documented contract yet.
- Paste: `paste-semantic-html` cleans Word / Google Docs / web HTML (Word lists via `mso-list`,
  `o:p`, images); `paste-rescue` fits several pasted blocks into a one-block slot.

## 8. The hosts, side by side

| | qti-example-editor | qti-coco | qti-construction (frontend) |
| --- | --- | --- | --- |
| Framework | none | Lit 3 | React 19 |
| Editor assembly | plain ProseMirror, ~190 lines | ProseKit, own copy of the interactions extension | ProseKit, own copy (and a third in `studio/`) |
| UI kit | `prosemirror-menu` | Tailwind 4 + daisyUI 5; **ProseKit's shadcn registry** (`@prosekit` in `components.json`): toolbar, slash, inline menu, table handle | **shadcn** (new-york) + Radix + Tailwind 4 |
| Attributes panel | local plugin | `prose-qti-ui` (Lit; once our shadcn-format registry) | `PropertiesPanel` on our panel metadata |
| Correct answer / scoring | in-place affordances; text-entry widget | in-place affordances; AI can set them | per-interaction answer editors, mapping editor, `CustomScoringNotice`, `qti-score-model`, RP block editor |
| Extras | — | AI chat dock, proposals, `prose-ai` diff (vendored) | PCI, graphic interactions, media, item dividers for paste-and-split, normalizer, layouts |
| Package versions | `workspace:*` | `2.0.0-next.0` | 1.24.1 / 1.8.1 + four local patches |

What every host builds again: the ProseKit assembly, a panel, menus from descriptors, listeners on
undocumented events, and its own knowledge of which attributes compose strips. That repetition is
what [plans/roadmap-editor-platform.md](../plans/roadmap-editor-platform.md) proposes to remove.

## 9. Around the editor

```mermaid
flowchart LR
  plugins["qti-editor-plugins<br/>@citolab/prose-plugin-core: PluginBundle, installPlugins<br/>prose-plugin-prosekit: definePluginBundles<br/>anchoring · marker"]
  candidates["qti-construction/frontend/qti-editor-candidates<br/>qti-score-model · prose-qti-processing ·<br/>prose-qti-graphic · qti-layout · qti-normalizer · …"]
  components["qti-components<br/>runtime player: qti-item / qti-test,<br/>host API, item.css"]
  editor["the editor packages"]
  plugins -- "editor-only, no schema, no QTI change" --> editor
  candidates -- "host code meant to move closer" --> editor
  editor -- "preview with the real runtime" --> components
```

- **qti-editor-plugins**: the contract for editor-only extras (D0: plain ProseMirror; D2: exported QTI
  identical with or without them; D26: no schema). Packages are scaffolded; the marker is first.
- **qti-components**: the editor renders interactions with its base classes and `item.css`, and hosts
  preview items with its `<qti-item>`. qti-components keeps a migration note for this repo
  (`qti-components/plans/host-migration/qti-editor.md`).

## 10. What this picture leaves out, or gets wrong on purpose

- `qti-item-divider`'s node spec, the full-assessment app and the test/package export are not in this
  repo any more; only the string handling in `core/composer` is.
- Document schema versioning and the schema fingerprint test: see [architecture.md](architecture.md)
  → Document Schema Versioning.
- AI: qti-coco's `editor-kit` (typed operations over the document, an agent on Azure with the
  qti-roundtrip MCP server) is host code; [plans/roadmap-ai-editor.md](../plans/roadmap-ai-editor.md)
  describes where that is going.
