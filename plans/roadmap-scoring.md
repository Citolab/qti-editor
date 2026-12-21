# Roadmap: scoring, and the attributes we keep

Written 2026-12-21. Status: decided in outline, nothing built. Lane per phase (see each); S2 changes
the item-body format, so it is `next`.

## The three cases (decided 2026-12-21)

How the editor treats an item's response processing (RP):

1. **Standard scoring — supported in the editor core.** `match_correct` or `map_response` per
   interaction. No RP is stored: it is a pure function of the interaction's attributes, so export
   generates it every time. Nothing can go stale, because there is no second copy.
2. **Anything else — kept verbatim, not edited.** RP the editor does not recognise is kept as XML on
   the side and merged back on export. The interactions it scores get `scoring="custom"`, and the
   editor leaves their scoring alone.
3. **Richer scoring — an API, not a feature.** Every host scores differently (Questify-style
   findings, a host that wants a block language such as Scratch for RP, …). So the core offers an
   extension point a host implements; it does not ship a scoring editor. `qti-score-model`
   (Marcel, `qti-construction/frontend/qti-editor-candidates/qti-score-model`, lift + generate,
   the model stored next to the XML with an `rpFingerprint`) is the first implementation of it.
   **It stays outside this repository** (decided 2026-12-21): this repo offers the API, and
   `qti-score-model` is a provider that uses it, owned and released where it lives now. Its README
   says it is written to move here; that is not the plan.

And alongside: **keep as many imported attributes as we can**, sorted into a few categories with
one rule each (below), so the PRs that just landed (#85–#109, Marcel) become a system rather than a
list.

## What exists today (checked 2026-12-21)

**Map-response is half-built, and lost on every round trip.**

- Import hoists `response-mapping` (JSON) and `response-processing` onto each interaction
  (`qti3-item-import/_shared/hoist.ts:61-66`), but **no node schema declares them**, so ProseMirror
  drops them on parse. `readResponseProcessing`, `normalizeDeclarationScoring` and
  `optionIdentifiersOf` in `components/shared/composer/response-processing.ts` have no callers;
  every `*.compose.ts` hard-codes `metadata.responseProcessing.internalKind`.
- What export really writes: choice, inline-choice, hottext, order, match, gap-match →
  `match_correct` with `score` as the increment, never a mapping; text-entry → `map_response` with
  every `correct-response` string worth `score` and one interaction-wide `case-sensitive`;
  select-point → `map_response_point` from `area-mappings`; extended-text → nothing. `lower-bound` /
  `upper-bound` are never written.
- The loss is in the snapshots: `ITEM002-editor.xml` loses the −1 for the wrong option and
  `lower-bound="0"` and comes out as `match_correct`; `ITEM003-editor.xml` loses the accepted
  alternative `breking`, which only existed as a map entry.
- One interaction → a `template` reference; several → inline rules that sum per declaration.
- Import recognises the standard templates by URI and written out inline (all sixteen Kennisnet
  items are inline, thirteen mapping-based): `qti3-item-import/_shared/response-processing.ts`.
- Anything else is **dropped and reported** (`_shared/response-processing-gaps.ts`).
- From `qti-assessment-item` only `identifier` and `title` reach the item body.
- **The `correct-response` codec has no escaping** (it splits on `,`): `"1,5"` cannot be an answer
  today. Match compose has a second, JSON-or-comma parser of its own.
- **No UI for points anywhere in the core.** `score` is in no `editableAttributes`; select-point
  areas are always worth 1; distractor penalties cannot be authored.
- The constraint reconcilers from #90/#103 (`max-choices`, association limits) clamp against the
  `correct-response` count, i.e. they assume `match_correct`. With a mapping a candidate may
  rightly select more than the correct answer; they must take the scoring model instead.
- qti-construction already has much of cases 2 and 3 as host code: a per-interaction answer
  editor registry, `CustomScoringNotice` (RP it did not generate is never overwritten silently), a
  points-per-key `MappingEditor`, `qti-score-model` and `prose-qti-processing` (a Scratch-like
  block editor for RP), in `frontend/qti-editor-candidates/`.

So S2/S3 are not polish: they fix a loss that happens on every import of a mapping-scored item.

## Categories of kept attributes

One rule per category. Every attribute the importer meets lands in exactly one; the probes'
`coverage.json` ([roadmap-editor-probes.md](roadmap-editor-probes.md)) can carry the category per
attribute, so the report shows it.

| # | Category | Examples | Rule |
| - | -------- | -------- | ---- |
| C1 | Content attributes | `class`, `id`, `lang`, `xml:lang`, `title`, `dir` on paragraphs, marks, tables, images | Kept as authored on the node or mark (#92). Exported unchanged. |
| C2 | Interaction attributes from the QTI spec | `shuffle`, `max-choices`, `min-choices`, `expected-length`, `pattern-mask`, `format`, `orientation`, `data-*-message`, `fixed`, `match-group` | Kept as authored on the interaction or choice (#85, #90, #94, #103). Editable or read-only through `editableAttributes`. |
| C3 | Scoring attributes (from the response declaration and RP) | `correct-response`, `mapping`, `mapping-default-value`, `mapping-lower-bound`, `mapping-upper-bound`, `score`, `case-sensitive`, `scoring`, `area-mappings` | Canonical, unprefixed, on the interaction. Hoisted on import, **stripped on export** and turned back into the declaration and the RP. One list: each interaction's `strippedAttributes`. |
| C4 | Item attributes (on `qti-assessment-item`) | `identifier`, `title` (today), `adaptive`, `time-dependent`, `label`, `xml:lang`, `tool-name`, `tool-version` | **Prefixed** on `qti-item-body` (S1), stripped there on export and written back onto the root. |
| C5 | Item parts outside the body the editor does not model | a custom RP, extra outcome declarations, template declarations, stylesheets, companion materials, modal feedback | Kept verbatim on the side (S4's mechanism), merged back on export. Not editable by hand. |
| C6 | Attributes with no known meaning | a vendor's `data-foo` on a `qti-value`, anything not in the XSD | The open "pass-through bag" question of [qti-attributes-kept-as-authored.md](qti-attributes-kept-as-authored.md). Not in this roadmap; reported, not kept, until that is decided. |

## Phases

| #  | Phase                                                              | Needs  | Lane   | Status |
| -- | ------------------------------------------------------------------ | ------ | ------ | ------ |
| S0 | Inventory: every attribute and item part sorted into C1–C6         | none   | —      | todo   |
| S1 | Item attributes, prefixed on the item body (C4)                    | S0     | `main` | todo   |
| S2 | One codec: escaping, `mapping` like `correct-response`, `scoring`  | S0     | `next` | todo   |
| S3 | Case 1 complete: `match_correct` and `map_response`, every interaction | S2  | `next` | todo   |
| S4 | Case 2: `scoring="custom"`, unrecognised RP kept verbatim (C5)     | S0     | `main` | todo   |
| S5 | Case 3: the scoring extension API; `qti-score-model` as its first user | S3, S4 | decide | idea |

```mermaid
flowchart LR
  S0["S0 inventory"] --> S1["S1 item attributes"]
  S0 --> S2["S2 one codec"] --> S3["S3 case 1 complete"]
  S0 --> S4["S4 case 2: custom, verbatim"]
  S3 --> S5["S5 case 3: extension API"]
  S4 --> S5
```

### S0 — inventory

- [ ] List every attribute the importer meets on the corpus (`apps/e2e` fixtures, Kennisnet, the
      qti-components items) and every child of `qti-assessment-item`, with its category C1–C6.
- [ ] Where a category is unclear (is `xml:lang` on the root C4, or C1 on the body?), decide here
      and write the rule into this table.
- [ ] Check the C3 list against `strippedAttributes` per interaction: it is the one source.

### S1 — item attributes on the item body

- [ ] Decide the prefix. Proposal: `item-` (`item-adaptive`, `item-time-dependent`, `item-label`,
      `item-tool-name`, `item-tool-version`, `item-xml-lang`): readable, cannot collide with
      `qti-item-body`'s own attributes, and still not a `data-*` mirror (`AGENTS.md`: the
      item-body format carries canonical attributes, no `data-*` mirrors).
- [ ] `identifier` and `title` stay unprefixed: renaming them breaks every saved item-body. If the
      prefix should cover them too, that is a `next` change with an import that reads both.
- [ ] Extend `roundtripItemBody` to copy them; export strips them from the body and writes them on
      the root. `tool-name`/`tool-version`: keep the imported ones, or does export stamp its own?
      Decide (proposal: export overwrites them, since the editor wrote the file).
- [ ] Probes for each, in the probes' `coverage.json` (family `item`).

### S2 — one codec for every interaction

The rule: **`mapping` is the `correct-response` list with a number next to each value.** Each key is
exactly a QTI `map-key`, as each `correct-response` value is exactly a `qti-value`.

```html
<qti-choice-interaction     correct-response="A B"          mapping="A=2 B=1 C=-1" …>
<qti-text-entry-interaction correct-response="Amsterdam"    mapping="Amsterdam=1 A'dam=1" …>
<qti-match-interaction      correct-response="C1 T1,C2 T2"  mapping="C1 T1=1,C2 T2=1,C1 T2=0.5" …>
```

(The separators are for illustration; the codec decides them.)

- [ ] **Escaping first.** The current codec splits on `,` with nothing to escape it. Define one
      escaping (a backslash, or percent-encoding of the separators) for list items, pair members
      and the `=` of a mapping entry, and use it in `parseResponseAttribute` /
      `serializeResponseAttribute`. Items saved without escaping must still read the same: a value
      without a backslash means what it means today.
- [ ] `mapping` in that codec, plus `mapping-default-value`, `mapping-lower-bound`,
      `mapping-upper-bound` → the `qti-mapping` attributes. One parser, one serialiser, shared by
      every interaction.
- [ ] Export, the same shape for every interaction: each `correct-response` value → `<qti-value>`;
      each mapping key → `<qti-map-entry map-key mapped-value>`; the three bounds → `qti-mapping`.
      Cardinality and base type derived as now.
- [ ] `response-mapping` (JSON) goes: import still reads it for one major and writes `mapping`.
      That is the breaking part, so this phase is on `next`.
- [ ] **Per-entry `case-sensitive`.** QTI's `qti-map-entry` has it per entry; the JSON had it; the
      string codec does not. Proposal: the interaction-wide `case-sensitive` attribute covers the
      common case, and an item with mixed case sensitivity is case 2 (`scoring="custom"`). Check the
      corpus in S0 before deciding.
- [ ] **One `scoring` attribute** replaces `response-processing`: absent = derived (a `mapping`
      means `map_response`, otherwise `match_correct`); `custom` = case 2; a provider id = case 3.
      Kept explicit only where derivation would be wrong (a declaration with a mapping that is
      scored by `match_correct`: keep the mapping, say `scoring="match-correct"`).
- [ ] Stale keys: `mapping` has the problem `correct-response` already has when a choice is deleted
      or renamed. The same code handles both (`pruneStaleMappingEntries` today, run on export);
      look at whether an `appendTransaction` that renames keys with the choice is worth it.
- [ ] **The one exception: select point.** Its keys are shapes (shape + coords), it exports to
      `qti-area-mapping` with `map_response_point`, and it already has `area-mappings`. It stays as
      it is.
- [ ] Update `docs/roundtrip-format.md` and the site's
      [itembody subformat](../apps/site/src/content/docs/packages/itembody-subformat.mdx) page.

### S3 — case 1 complete

- [ ] `match_correct` and `map_response` for every interaction with a response (choice, text-entry,
      inline-choice, order, match, gap-match, hottext, extended-text where scored), through the S2
      codec. `map_response_point` for select point.
- [ ] **One interaction:** export references the standard template (as now). Import recognises both
      the template reference and the inline form (as now).
- [ ] **Several interactions: on hold (decided 2026-12-21).** Today's behaviour stays: inline rules
      that sum per declaration. Whether that is the supported shape, or a several-interaction item
      is case 2 unless it is exactly that sum, is decided later.
- [ ] Runtime tests in the regression harness for each, a correct and an incorrect response
      (`AGENTS.md` → Testing Architecture), plus a mapped partial score.
- [ ] For authors used to Word: the attributes panel shows the answer and the points in their words
      ("Correct: B — 2 points; C: −1 point"), the same readable description the AI editor's scoring
      notice needs ([roadmap-ai-editor.md](roadmap-ai-editor.md) A1).

### S4 — case 2: kept verbatim, `scoring="custom"`

- [ ] **Granularity.** RP is one program, not one per interaction. Proposal: if any rule is not
      recognised, the whole `qti-response-processing` is kept verbatim, and every interaction whose
      response identifier it reads gets `scoring="custom"`. The others keep case 1. Splitting a
      program into "ours" and "theirs" is not attempted.
- [ ] Also kept verbatim for those interactions: their `qti-response-declaration` (a custom program
      may rely on a mapping or a cardinality the attributes cannot express), and the outcome
      declarations the RP writes besides `SCORE` and `MAXSCORE` (C5).
- [ ] **Where it is kept.** Not in exported QTI as non-QTI markup. Options to decide: an attribute on
      `qti-item-body` holding the XML (simple, stripped on export, survives copy and paste of the
      body); or a ProseMirror doc attribute that the host saves next to the item body. Proposal: the
      doc attribute, mirrored onto the item body in the roundtrip format, like `identifier`.
- [ ] Export merges it back in place of the generated RP for those identifiers.
- [ ] **What the author may still do.** The content stays editable. Changing a choice's identifier,
      or deleting a choice, that the kept RP refers to would break the score silently: those edits
      warn ("This question uses scoring the editor cannot show; deleting this option may break
      it"), or the identifiers are locked. Decide.
- [ ] The `schema-gaps` finding changes from "dropped" to "kept, not editable" (a new outcome kind,
      next to the island of the probes' P4); hosts that render the findings show the softer text.
- [ ] The AI editor may change a custom RP ([roadmap-ai-editor.md](roadmap-ai-editor.md)): it edits
      the XML, so the kept copy is just part of the item to it.

### S5 — case 3: the scoring extension API (idea)

The core does not ship a scoring editor; it lets a host plug one in. Sketch, to be designed against
`qti-score-model`'s real needs:

```ts
interface ScoringProvider<Model> {
  id: string;                                   // written as scoring="<id>"
  /** On import: can this provider take over the item's RP? Returns its model or null. */
  lift(itemDoc: XMLDocument, responses: DeclaredResponse[]): Model | null;
  /** On export: the RP, outcome declarations and mappings for its interactions. */
  generate(model: Model, responses: DeclaredResponse[]): GeneratedScoring;
  /** Ties the model to the XML it generated; a mismatch on load means "edited elsewhere". */
  fingerprint(generated: GeneratedScoring): string;
}
```

- [ ] What the core gives a provider: the declared responses from the editor's composer
      (identifier, cardinality, base type, correct response, keys: `qti-score-model`'s
      `DeclaredResponse`), and a hook on export to put the provider's RP in place.
- [ ] What the provider owns: its model, its UI (rendered by the host, as with every other menu
      here), its storage. The original XML is always kept next to the model (S4's slot), so a
      provider that is missing, or a fingerprint that does not match, falls back to case 2.
- [ ] `qti-score-model` stays in its own repository and is the first provider: it depends on the
      published API, this repo does not depend on it. A host that wants a Scratch-like RP editor
      writes a second one against the same interface. The API is designed with `qti-score-model`
      as its test case, so it must be able to do everything `qti-score-model` needs (lift, generate,
      fingerprint, `DeclaredResponse`) without a change on its side beyond the adapter.
- [ ] A contract test in this repo with a minimal fake provider, so the API cannot break a provider
      silently; `qti-score-model` runs the same contract on its side.
- [ ] Where the model is stored is the host's call (a sidecar file in the package, a database row);
      the core only hands it over and takes it back. Decide whether the core offers a default.
- [ ] Lane: additive (`main`) if it only adds the interface and the hook; `next` if S2's `scoring`
      attribute has to change shape for it.

## Open questions

- Several interactions in one item (S3): the inline sum as the supported shape, or case 2?
- S4: whole-RP granularity, and lock or warn on identifiers a custom RP uses.
- S1: does the prefix cover `identifier` and `title` too (breaking)?
- S2: escaping syntax; per-entry `case-sensitive`.
- S5: where a provider's model lives, and whether the core offers a default store.

## Not in this roadmap

- A scoring UI in the core beyond the attributes panel's readable summary.
- `qti-score-model` itself: it stays in its own repository; only the API it plugs into is here.
- Template processing, adaptive items, test-level outcome processing.
- The pass-through bag for unknown attributes (C6): [qti-attributes-kept-as-authored.md](qti-attributes-kept-as-authored.md).
