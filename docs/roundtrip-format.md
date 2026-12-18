# The roundtrip QTI format

The editor saves and loads a QTI **item body**, not a whole assessment item. That body is the single
source of truth: everything the author has decided lives on the elements themselves, including things
QTI 3.0 has no attribute for — which answer is correct, what an interaction is worth.

Two formats, one document:

| | what it is | who reads it |
|---|---|---|
| **roundtrip** | the item body, with authoring attributes on the interactions | the editor |
| **QTI 3.0** | a complete `<qti-assessment-item>` with declarations and response processing | everyone else |

Export folds the authoring attributes into standard declarations and strips them. Import hoists them
back out. Both directions are idempotent, so feeding either format back through its own pipeline is a
no-op rather than an error.

## The authoring attributes

Each interaction declares which attributes are its own in `composer/metadata.ts`, as
`strippedAttributes` — named for what export does with them.

| attribute | on | recovered on import from |
|---|---|---|
| `correct-response` | all interactions except extended-text | `qti-correct-response` in the matching `qti-response-declaration` |
| `score` | every interaction | `qti-response-processing` (defaults to `1`) |
| `case-sensitive` | text-entry | **nothing — editor-only** |
| `area-mappings` | select-point | `qti-area-mapping` (see below) |

Extended-text has no `correct-response` because there is no correct answer to record; it carries
`score` alone.

A text entry without a `correct-response` exports the same way. Its `map_response` template scores
through a `qti-mapping` built from the accepted answers, and with none there is nothing to map
through — so it contributes no response processing, and only `SCORE` and `MAXSCORE` (from `score`)
are declared, for a human to award.

### `correct-response`

One attribute, comma-separated, whatever the interaction's shape. A choice interaction writes
`"choice1,choice3"`; the pair-based interactions — match and gap-match — write
`"source target"` inside each entry and commas between them:
`"left_druk right_pascal,left_frequentie right_hertz"`. Keeping one spelling across every
interaction is what lets a single shared codec read and write them all.

On export it becomes `qti-correct-response` inside the response declaration, with the base type and
cardinality the interaction requires. On import the per-type transforms read it back.

### `score`

What a correct response is worth. Absent, it is `1`.

Recovering it on import is the fiddly half, because QTI expresses scoring as a *program* rather than
a number. `extractItemScore` reads `qti-response-processing` and:

- returns `1` when the item uses the standard `match_correct` template — that template is worth one
  mark by definition and carries no number to read;
- otherwise looks for a `qti-set-outcome-value identifier="SCORE"` and takes the first positive
  `qti-base-value`, whether it sits directly under it or inside a `qti-sum`;
- falls back to `1`.

So a hand-written item with unusual response processing imports at `1` rather than failing. That is
deliberate: a wrong score is visible and editable in the panel, an import error is not.

## Select-point is the exception

Every other interaction says "these are the right answers" with `qti-correct-response`. Select-point
says it with an **area mapping** — the correct answer is a region, not a value:

```xml
<qti-response-declaration identifier="RESPONSE" base-type="point" cardinality="single">
  <qti-area-mapping default-value="0">
    <qti-area-map-entry shape="circle" coords="191,393,10" mapped-value="1"/>
  </qti-area-mapping>
</qti-response-declaration>
```

Three consequences:

1. **The editor mirrors it as JSON.** `area-mappings` holds the entries as
   `[{"shape":"circle","coords":"191,393,10","mappedValue":1,"defaultValue":0}]`, because a
   comma-separated string cannot express a shape.
2. **`correct-response` is derived, not authored.** The runtime also wants a plain point list, so
   import computes one from the shape centres — the centre of a circle, the centre of a rect — when
   the source has no literal `qti-correct-response`.
3. **Scoring uses a different template**: `map_response_point` rather than `match_correct`, since the
   score comes from which region was hit.

Round-tripping is lossless in both directions: `area-mappings` composes back into
`qti-area-mapping`, and import reconstructs it from the same element.

`case-sensitive` on text-entry is the genuine loss. There is no standard QTI element that carries it,
so a third-party item that never had it imports without it. That is a documented one-way attribute,
not a bug to fix.

A select-point **prompt** is the other one. It carries text alone: import reads it with `textContent`
and compose rebuilds it from that string, so a picture placed in the prompt survives the roundtrip
format — which `pmToHtml` writes without the composer — but not the QTI 3.0 export. Every other
interaction keeps its prompt as authored. Same category as `case-sensitive`: a documented one-way
limitation rather than a bug.

## Content attributes

Item content — paragraphs, headings, lists, tables, images, marks, spans, and the prompt and choice
paragraphs inside interactions — keeps `class`, `id`, `lang`, `xml:lang` and `title`, the global attributes
QTI 3 gives every content element. They are plain QTI, not authoring attributes: export writes them
as they are, and nothing strips or reconstructs them.

- **`lang` and `xml:lang` are not merged.** QTI 3 allows both, on the same element too. Each is
  exported as the attribute it was imported as: `<p lang="fr">` stays `lang`, `<p xml:lang="fr">`
  stays `xml:lang`, and an element with both keeps both. The editor does not add `xml:lang` where an
  item used `lang`.
- **The item's own language** is not one of these: `xml:lang` on `qti-assessment-item` comes from
  the export context (`lang`), as before.
- **Duplicate ids are not repaired.** An imported item with two equal ids exports them that way. The
  editor only clears an id that an edit copies (Enter in the middle of a block, a pasted copy).
- **A `<span>` without any of the four** carries nothing and is unwrapped on import.

## QTI attributes kept as authored

The other direction: standard QTI attributes the editor does not author, on an element it does model
— `expected-length` on a text entry, `min-choices` on a choice interaction. An attribute the node
spec has no slot for is gone after the first save, so the node models it even when nothing edits it.

- **Semantic attributes are kept verbatim.** The node holds the value as written, defaults to `null`
  ("not written") so a node created in the editor serialises as before, and writes it back
  unchanged. `qtiAttributes` in `@citolab/prose-qti/components/shared` builds the `attrs`, `parse`
  and `domAttrs` for a spec; its integers read text that is not an integer as `null`, so nothing is
  ever written as `"NaN"`.
- **Spelling-only defaults are not chased.** An attribute whose value is the XSD default —
  `shuffle="false"`, `fixed="false"`, `min-choices="0"`, `show-hide="show"` — means the same as no
  attribute. The editor adds no flag to remember that the source spelled it out; a composer that
  already normalises a default keeps doing so.
- **A kept constraint must not contradict what the author edits.** An attribute that limits what a
  candidate may answer is either editable in the attributes panel, or the composer reconciles it
  with what the author did edit — the correct response, the number of choices — and reports the
  change as a `ComposerWarning` with code `CONSTRAINT_RECONCILED` (`reconcileKeptConstraint`, also
  in `components/shared`). Kept but hidden and unreconciled, it can make the authored correct
  response unreachable.
- **An attribute that points at something the editor does not keep is not kept either**:
  `template-identifier` (template declarations are not composed), `string-identifier` (a second
  response variable). Kept alone, it would reference a variable the saved item no longer declares.

Generic pass-through of `data-*`, `aria-*` and the global attributes is a separate, open question;
see `plans/qti-attributes-kept-as-authored.md`.

## Adding an authoring attribute

1. Add it to `strippedAttributes` in the interaction's `composer/metadata.ts`, so export strips it.
2. Read it in that interaction's `.compose.ts` and fold it into the response declaration — or into
   whatever element it belongs in.
3. Decide whether it survives a third-party round trip. If standard QTI can express it, teach the
   matching transform in `qti3-item-import/roundtrip-<name>/` to hoist it back. If it cannot, say so
   here, as `case-sensitive` does.

Step 3 is the one that gets skipped, and skipping it is silent: the attribute works perfectly until
someone opens an item the editor did not write.

## Related

- [Node API](./node-api.md) — running this conversion outside a browser
- The published docs site carries a longer version of this page, with the composer internals:
  [qti-editor.citolab.nl](https://qti-editor.citolab.nl/)
