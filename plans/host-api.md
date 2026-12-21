# Host API: building a QTI item editor on our packages

**Draft, 2026-12-21** — phase E0 of [roadmap-editor-platform.md](roadmap-editor-platform.md). Modelled
on qti-components' `plans/host-api.md`, and written as the reference page a host will read. The
**Now** column says what exists today, so the difference is the work. A name whose **Now** cell gives
another name is not built yet: use the name in **Now** until it ships. Nothing here is decided until
E0 closes; the open decisions are at the end.

A **host** is whoever builds an editor from these packages: the example app here, qti-coco,
qti-construction, qti-editor-full-assessment, the qti-roundtrip MCP server, or a third party.

## The rule

You build on one of **three entry points**, from low to high. Pick the highest one that fits; you
can always drop a level.

| Entry point | You get | You build | For |
| --- | --- | --- | --- |
| **The core** (`@citolab/prose-qti`) | a ProseMirror schema, the interaction plugins, import and export | the editor, all UI | hosts that know ProseMirror (or ProseKit) and want full control |
| **The authoring model** (`@citolab/prose-qti/authoring`) | data and commands for panels, menus, answers and points, readable scoring | the UI that renders them, in any framework | hosts with their own design system (coco: Lit, construction: React/shadcn) |
| **The drop-in** (`<qc-editor>`, `@citolab/qti-editor`) | a whole item editor as one element | storage, media, item banks, AI | hosts that want an editor on a page |

You talk to it through what this page lists: functions and options, the descriptors you pass in,
`qc-editor-*` events, hooks, design tokens. **Anything not on this page is internal** and may change in
any release — in particular every deep import below an entry point.

```ts
// The core, plain ProseMirror: the principle in a few lines.
import { createQtiSchema, qtiPlugins, importItem, exportItem } from '@citolab/prose-qti';

const schema = createQtiSchema();
const { doc, gaps, warnings } = importItem(xml, schema);
const view = new EditorView(el, {
  state: EditorState.create({ doc, plugins: [...qtiPlugins(schema), ...myPlugins] }),
});
const { xml: out } = exportItem(view.state.doc, schema);
```

```html
<!-- The drop-in. -->
<qc-editor src="/items/item001.xml" locale="nl"></qc-editor>
<script type="module">
  const editor = document.querySelector('qc-editor');
  editor.addEventListener('qc-editor-changed', () => save(editor.getXml()));
</script>
```

## What you may and may not do

"May" is supported: it keeps working within a major and changes only with a migration note. "May
not" works today in places but is internal: it can break in any minor, without notice.

| | You may | You may not |
| --- | --- | --- |
| **Access** | the entry points on this page (`@citolab/prose-qti`, `/authoring`, `/prosekit`, `/elements`, `/register`, the CSS files, `@citolab/qti-editor`); the types they export | import below an entry point (`components/*/…`, `components/shared/…`, `qti3-item-import/roundtrip-*`, `core/composer`); query the shadow roots of our elements |
| **Call and set** | the functions, options, properties and methods on this page; ProseMirror commands we export | other exported-looking members; set attributes on our nodes outside a transaction |
| **Listen** | the `qc-editor-*` events on this page | `qti:*`, `qti-*` and other internal events (e.g. `qti-prosemirror-node-attrs-change`); our ProseMirror plugin state |
| **Send** | the `qc-editor-*` requests this page lists, on the editor's root element | internal events, e.g. dispatching attribute-change events at our elements |
| **Style** | the `--qc-*` tokens of qti-components; `item.css` then our `core-css.css` and (opt-in) `decorations.css`, in that order; the classes and elements of the QTI shared vocabulary an item carries | `::part()` and `:state()` of our elements; selectors on our editor elements; our class names; the structure inside our shadow roots |
| **Alter** | item XML through the import and export transforms (hooks); the document through ProseMirror transactions; the schema through `extraNodes` and registered interactions | the exported QTI after we produce it, to undo what we did (use an export transform); node specs we ship (wrap or replace through the registry) |
| **Add** | your own ProseMirror plugins, after ours; your own interactions (a descriptor); editor-only behaviour as a qti-editor-plugins bundle; your UI around the editor | markup inside our interaction elements; MutationObservers on our DOM (use an event or a hook; if one is missing, that is our bug) |
| **Extend** | write an `InteractionDescriptor`; implement a `ScoringProvider`; a registry item you copied is yours to change | subclass our edit elements; register your elements under a `qti-` or `qc-` name |

## The core

### Schema

| Member | Signature | What it is | Now |
| --- | --- | --- | --- |
| `createQtiSchema` | `(options?: { interactions?, include?, extraNodes? }) => Schema` | The document schema: basic QTI content, the registered interactions, your extra nodes. | exists, without `interactions` (the list is fixed) |
| `qtiBasicNodes`, `qtiBasicMarks` | `Record<string, NodeSpec \| MarkSpec>` | The content nodes and marks, for a host that composes its own schema. | exists (`@citolab/prose-qti/schema`) |
| `schemaToJson` | `(schema) => SchemaJson` | The content model as JSON (for tools and AI). | exists (`/schema`) |

### Interactions and the registry

| Member | Signature | What it is | Now |
| --- | --- | --- | --- |
| `InteractionDescriptor` | type | Everything about one interaction: node specs, commands, plugins, decorations, the attribute table, compose. | exists (`/interfaces`), without the attribute table (`composerMetadata` + `attributePanelMetadata` instead) |
| `defaultInteractions` | `readonly InteractionDescriptor[]` | The nine interactions and the rubric block we ship. | `listInteractionDescriptors()` (`/core/interactions/composer`) |
| `interactions` option | `InteractionDescriptor[]` | Passed to `createQtiSchema`, `qtiPlugins`, `importItem` and `exportItem` alike: **the** list of interactions this editor knows, yours included. | new; today the list is a fixed array (`registeredDescriptors`), and a host's own interaction gets no compose step, no stripped attributes and no panel |
| `defineAttributes` | `(table) => AttributeTable` | One table per node: QTI name, type, role (`kept`, `authoring`, `global`), editable, allowed values, constraint. Generates attrs, `parseDOM`/`toDOM`, the attributes export strips, the panel fields. | new; today `qtiAttributes()`, `withGlobalAttrs`, `strippedAttributes` and `editableAttributes` separately |

Guide to write: "Add your own interaction" (a descriptor from scratch, with compose and an attribute
table), tested by the `custom-interaction` example.

### Plugins

| Member | Signature | What it is | Now |
| --- | --- | --- | --- |
| `qtiPlugins` | `(schema, options?: { interactions?, authoring?, decorations?, keys?, onWarning? }) => Plugin[]` | Every plugin the editor needs: interaction plugins, keymaps, decorations, the MathML node view, attribute sync. Put your own plugins **after** these. | new; today the host assembles them by hand (~190 lines in the example app) and must remember `nodeAttrsSyncPlugin` |
| `authoring` option | `boolean` (default `true`) | `false` gives a read-only editor: no edit chrome, no authoring keys. As qti-editor-plugins' `authoring`. | new |
| `keys` option | `Record<string, string \| null>` keyed `"<interaction>.<action>"` | Rebind or unbind our keys, as qti-editor-plugins' D46. | new; keymaps are built by hand from `enterCommand`/`backspaceCommand` |
| `defineQtiEditor` | `(options) => Extension` (`@citolab/prose-qti/prosekit`) | The same as `qtiPlugins` plus the schema, for ProseKit; at `Priority.low` so your extensions win. | `defineQtiExtension()`; three hosts keep their own copy of the assembly |

### Import

| Member | Signature | What it is | Now |
| --- | --- | --- | --- |
| `importItem` | `(xml: string, schema, options?) => { doc, gaps, warnings }` | QTI 3 item XML to a ProseMirror document, with what the editor could not keep. | `itemBodyAndGapsFromString` + `parseItemBody`, or `importItemFromString` (no gaps) |
| `importItemFromUrl` | `(url, schema, options?) => Promise<{ doc, gaps, warnings }>` | The same from a URL; relative asset URLs resolved against it. | `itemBodyAndGapsFromUrl` + `parseItemBody` |
| `gaps` | `SchemaGapOutcome` | What was dropped or kept as is: elements the schema cannot hold, response processing it cannot model. You render the notice. | exists (`@citolab/prose-extensions/schema-gaps`), returned by the `…AndGaps…` functions |
| options `assetBasePath`, `transforms` | | Where assets resolve; the roundtrip transforms (default `defaultRoundtripTransforms`, yours appended). | exist (`RoundtripImportOptions`) |

### Export

| Member | Signature | What it is | Now |
| --- | --- | --- | --- |
| `exportItem` | `(doc, schema, options?) => { xml, warnings }` | A ProseMirror document to standard QTI 3 item XML: declarations, outcomes and response processing generated from the interactions. | `exportItemXml` / `qtiItemFromProsemirror`; warnings only go to `console.warn` |
| options `identifier`, `title`, `transforms` | | Item identity (default: from the document); export transforms on the item body. | exist (`RoundtripExportContext`, `RoundtripExportOptions`) |
| `splitDocument`, `joinItems` | `(doc) => doc[]`, `(docs) => doc` | The linear document: several items in one document, separated by `qc-item-divider`. | string handling in `core/composer` (`qti-item-divider`); the node lives in hosts |

### Warnings

One shape everywhere — import, export, plugins — and the same as qti-editor-plugins' `PluginWarning`:

```ts
interface QcWarning {
  code: string;      // e.g. 'CONSTRAINT_RECONCILED', 'MAPPING_ENTRY_STALE', 'key-clash'
  source: string;    // the interaction or bundle it is about
  message: string;   // English, for logs; translate by `code`
}
```

Returned in `warnings`, and passed to `onWarning` where you give one. Without `onWarning` they go to
`console.warn`, so none is lost silently. **Now:** `ComposerWarning` exists with 10 codes, logged only.

## The authoring model

Framework-free data and commands for the UI a host renders. No ProseKit, no Lit, no framework.
(`@citolab/prose-qti/authoring`, all **new**.)

| Member | Signature | What it is | Now |
| --- | --- | --- | --- |
| `getAttributeFields` | `(state, pos) => FieldGroup[]` | The fields of the node at `pos`, grouped (content / behaviour / scoring): type, value, allowed values, label key, validation. Every interaction gets them. | `getNodeAttributePanelMetadataByNodeTypeName` (an allowlist; control type guessed from the value; friendly editors replace the whole list) |
| `setAttributes` | `(pos, attrs) => Command` | Change attributes, with the interaction's constraints reconciled. | hosts dispatch an attribute-patch event or `setNodeMarkup` |
| `getAnswerModel` | `(state, pos) => AnswerModel` | The interaction's correct answer and points per option or pair, labelled with the option's text. | new; each interaction's in-place affordances, construction's answer editors |
| `setCorrectResponse`, `setPoints`, `setMapping` | `Command` factories | Change the answer and the points without side effects (no silent `max-choices` change). | new |
| `describeScoring` | `(state, pos, locale) => string` | "Correct: B — 2 points; C: −1 point." | new |
| `getInsertItems` | `(schema, interactions) => InsertItem[]` | `{ id, labelKey, icon, group, command }` for toolbars, slash and insert menus. | hosts build it from descriptors (three copies) |
| `messages` | `(locale) => Messages` | The labels and help texts for the keys above (nl, en). | `components/shared/i18n` (a deep import today) |

## The drop-in: `<qc-editor>`

A Lit element in its own package, built on the authoring model and ProseKit's UI primitives
(the "full" registry item, prebuilt). All **new**.

| Property | Attribute | Type | What it is |
| --- | --- | --- | --- |
| `src` | `src` | `string` | URL of a QTI 3 item. Changing it loads another item. |
| `xml` | — | `string` | Item XML to load instead of `src`. |
| `locale` | `locale` | `'nl' \| 'en'` | UI language. |
| `authoring` | `authoring` | `boolean` (default `true`) | `false` renders it read-only. |
| `interactions` | — | `InteractionDescriptor[]` | Interactions besides ours. |
| `plugins` | — | `PluginBundle[]` | qti-editor-plugins bundles to install. |

| Method | What it does |
| --- | --- |
| `getXml(): { xml, warnings }` | The item as QTI 3. |
| `load(xml): { gaps, warnings }` | Replace the item. |
| `focus()` | Focus the editor. |

It **does**: load and save an item, edit every interaction we ship including its answer and points,
report what it could not keep. It **does not**: storage, item banks, media libraries, AI, packaging —
you do those, through events and hooks.

## Events

**Naming**, as qti-components: `qc-editor-<word>`. A notification is past tense (`changed`,
`loaded`). A request asks the host or the editor to do something and is a verb (`open-settings`).
A hook that may change or stop what happens is the plain verb and cancelable or carries `waitUntil`
(see Hooks). Public events bubble and are `composed`; internal ones are neither. All are typed in a
`public-events.ts` merged into `HTMLElementEventMap`, and a test fails on an undeclared `qc-` event.

Where they fire: on the editor's root element — `view.dom` for the core and the authoring model,
`<qc-editor>` itself for the drop-in.

### Events you listen to

| Event | Detail | When | Now |
| --- | --- | --- | --- |
| `qc-editor-loaded` | `{ gaps, warnings }` | An item was imported into the editor. | new |
| `qc-editor-changed` | `{ doc, docChanged: true }` | The document changed (debounced, after the transaction). | `qti:editor:change` (always) and `qti:content:change` (name configurable), via `qtiEditorEventsExtension` (ProseKit only) |
| `qc-editor-selection-changed` | `{ from, to, node?, interaction? }` | The selection moved. | `qti:editor:selection` and `qti:selection:change` (ProseKit only) |
| `qc-editor-gaps-found` | `SchemaGapOutcome` | Import or paste met content the editor could not keep. | returned from the `…AndGaps…` functions only |
| `qc-editor-warned` | `QcWarning` | Any warning, if you prefer an event to `onWarning`. | `console.warn` |

### Events you handle (requests from the editor to the host)

| Event | Detail | Meaning | Now |
| --- | --- | --- | --- |
| `qc-editor-open-settings` | `{ pos, nodeTypeName, tagName, attrs }` | The author asked for an element's settings (the gear on an interaction): show your panel. | `qti:node-settings:open` (`QTI_OPEN_NODE_SETTINGS_EVENT`) |
| `qc-editor-insert-image` | `{ pos }` | The author wants an image: open your media picker, then run `insertImage`. | coco's document-level `INSERT_IMAGE_EVENT` (host code) |

### Not host API (internal, renamed or removed)

`qti-prosemirror-node-attrs-change` (between our elements and `nodeAttrsSyncPlugin`, installed by
`qtiPlugins`), `qti:correct-response:toggle`, `qti:hottext:wrap-selection`, `qti-inline-choice-focus`,
`match-*`, `gap-association-change`, `order-response-change`, `dummy-drag-*`, `qti:code:update`.

## Hooks

The forms are qti-components': **change what we are about to do** (`waitUntil`), **may stop us**
(cancelable), **replaces what we do** (a provider). For the core they are options; for the drop-in
they are events with the same detail.

| Hook | Core option | Drop-in event | What you can do | Now |
| --- | --- | --- | --- | --- |
| Import transform | `importItem(…, { transforms })` | `qc-editor-import` with `{ xmlDoc, waitUntil }` | Change the item before it is parsed (e.g. lift your own markup, rewrite asset URLs). | `RoundtripImportOptions.transforms` |
| Export transform | `exportItem(…, { transforms })` | `qc-editor-export` with `{ xmlDoc, waitUntil }` | Change the item body before it is wrapped (e.g. restore a host attribute). | `RoundtripExportOptions.transforms` |
| Insert | — | `qc-editor-insert`, cancelable, `{ id, pos }` | Stop an insert, or do it your way (e.g. an interaction your bank forbids). | new |
| Scoring provider | `scoringProviders: ScoringProvider[]` | property `scoringProviders` | Take over response processing your own way. | new; [roadmap-scoring.md](roadmap-scoring.md) S5 |

```ts
interface ScoringProvider<Model = unknown> {
  id: string;   // written as scoring="<id>" on the interactions it scores
  lift(itemDoc: XMLDocument, responses: DeclaredResponse[]): Model | null;
  generate(model: Model, responses: DeclaredResponse[]): GeneratedScoring;
  fingerprint(generated: GeneratedScoring): string;
}
```

A provider that is missing, or whose fingerprint no longer matches, falls back to `scoring="custom"`:
the response processing is kept verbatim and the editor leaves it alone. `qti-score-model` is the
first provider and stays in its own repository.

## Editor-only behaviour: plugin bundles

Behaviour that does not change the document or the exported QTI (markers, comments, AI review
chrome, block selection) is a **bundle** from [qti-editor-plugins](https://github.com/Citolab/qti-editor-plugins):
`installPlugins(bundles, { authoring, keys, onWarning })` for plain ProseMirror, `definePluginBundles`
for ProseKit, `plugins` on `<qc-editor>`. Bundles cannot add schema (its D26); QTI content belongs in
the core.

## Styling

- Load `@qti-components/theme/item.css`, then `@citolab/prose-qti/core-css.css`, then (only with
  decorations) `@citolab/prose-qti/decorations.css`. The order matters: cascade layers.
- Restyle with qti-components' `--qc-*` tokens. Where a look cannot be had with a token, ask for one.
- Parts and states of our elements are ours, documented for our own sheets, not host API.
- Registry items you copy (`@citolab/<framework>-…`) are your source to restyle as you like; the
  authoring model and events they call are the API, their markup is not.

## Names

- QTI elements keep their QTI names (`qti-choice-interaction`, …): the document is QTI.
- Elements and attributes that are ours and not QTI are `qc-*`: `qc-item-divider`, `qc-editor`, and
  the editor-only elements (`dummy-drag` and the edit wrappers) when they are renamed. `qti-` belongs
  to 1EdTech.
- Authoring attributes on interactions in the roundtrip item body stay canonical and unprefixed
  (`correct-response`, `mapping`, `score`, `scoring`, …): they never reach exported QTI
  ([roundtrip-format.md](../docs/roundtrip-format.md)).

## Stability

- A member on this page keeps working within a major and changes only with a migration note in
  `plans/host-migration/<host>.md` (as qti-components keeps them), one file per host we know of.
- No aliases for renamed members across a major: the migration note says what to change.
- Removed or made internal in 2.0 (proposed): the `components/*/*` wildcard exports, the twelve
  `qti3-item-import/roundtrip-*` subpaths, `core` / `core/composer` as public paths, the `qti:*`
  event names, `registerQtiInteractionElements` (folded into `/register`), `qti-item-divider`.

## How this is enforced

- API Extractor reports per package (`api/*.api.md`), checked in CI, with `@public` / `@internal`.
- `public-events.ts` and a test that fails on an undeclared `qc-` event.
- The examples (one `index.html` per flavour) use only this page; each lists the members and hooks
  it uses. They are the contract tests.
- The `exports` map lists only the entry points above.

## Open decisions

1. The drop-in's package: `@citolab/qti-editor` or a subpath?
2. `/authoring` as a subpath of `prose-qti` or its own package?
3. Does the core fire `qc-editor-*` events itself (a plugin in `qtiPlugins`), or only the ProseKit
   adapter and the drop-in? Proposal: `qtiPlugins` fires them on `view.dom`, so every host gets them.
4. Which editor-only elements are renamed to `qc-*` in 2.0, and is that worth the churn now?
5. `onWarning` and the `qc-editor-warned` event both, or one?
6. Do import and export become async everywhere (so `waitUntil` works the same in the core), or do
   the core's transforms stay synchronous?
7. The per-host migration files: start them here now (coco, construction, full-assessment), or when
   2.0 nears stable?
