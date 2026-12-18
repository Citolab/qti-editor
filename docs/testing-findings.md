# Testing Findings

A running log of product bugs, upstream gaps, and design smells surfaced while
building out the regression suite. Each entry records what was found, how it was
verified, and what still needs to happen — so nothing gets silently worked
around inside a test.

Status legend: **fixed** · **open** · **upstream** (needs a change outside this repo) · **accepted** (documented, no action planned)

---

## 1. `Enter` was bound to `undefined` in two hottext stories — **fixed**

`item011-qti-hottext-interaction.regression.stories.ts:66` and `…item012…:66` did:

```ts
keymap({ Enter: hottextInteractionDescriptor.enterCommand })
```

`enterCommand` is optional on `InteractionDescriptor` (`packages/prose-qti/src/interfaces/descriptor.ts:55`) and was defined only on the **choice, match, associate, gap-match and inline-choice** descriptors — never hottext. (Associate has since been removed.) The keymap therefore bound `Enter` to `undefined` (a silent no-op).

- **Why it survived**: Vite never typechecks, so `pnpm test` stayed green. `tsc` flags it immediately.
- **Resolution**: removed the dead entry; `baseKeymap` handles Enter. Hottext genuinely has no Enter affordance — its children *wrap existing text* rather than forming a list of siblings, unlike the interactions that do define `enterCommand`.
- **Follow-up**: none for the code, but it is the strongest argument for the `Typecheck` CI gate added alongside.

## 2. Unused import in the select-point story — **fixed**

`item016-qti-select-point-interaction.regression.stories.ts:28` imported `nodeAttrsSyncPlugin` without using it (`TS6133`). Removed.

## 3. Interaction controls expose no ARIA roles — **upstream** (`@citolab/qti-components`)

Role-based queries cannot address any custom-element interaction control. Verified empirically against the live runtime; every role query returns **0 matches** in *both* query engines:

| query | shadow-dom-testing-library | vitest `page` locators |
| --- | --- | --- |
| `radiogroup`, `radio`, `option`, `listbox`, `group`, `checkbox` | 0 | 0 |
| text (`'Xenon (Xe)'`) | 1 | 1 |

Root causes, both real:

1. `qti-choice-interaction` **does** set a role — but through `ElementInternals` (`internals.role = 'radiogroup'`). `getAttribute('role')` returns `null`, and neither testing-library (attribute + `dom-accessibility-api`) nor Ivya/Playwright consults `ElementInternals`. The role is invisible to tooling and to some AT.
2. `qti-simple-choice` has **no role at all** — it carries `tabindex="0"` (so it is focusable) but its control is a bare `<div part="control">` with no `role="radio"`/`role="checkbox"` and no `aria-checked`. Focusable, but semantically anonymous.

By contrast `qti-text-entry-interaction` renders a real `<input part="input" type="text">`, so `getByRole('textbox')` works there — proof the tooling is fine and the gap is in the components.

- **Impact on tests**: interaction tests query by **text/label**, not role. This is a workaround, not a preference.
- **Impact on users**: screen-reader users cannot perceive choice state. This is an accessibility defect, not just a testing inconvenience.
- **Proposed upstream change**: reflect roles as attributes (or add them alongside the `ElementInternals` assignment) — `role="radio"`/`"checkbox"` plus `aria-checked` on `qti-simple-choice`, `role="radiogroup"`/`"group"` on the interaction. Would suit the `breaking-changes-for-editor-release` branch.
- **Migrate tests to `getByShadowRole` once this lands.**

## 4. `qti-text-entry-interaction` does not commit on input — **open**

Filling the input is not enough to update the response variable; the value only reaches `RESPONSE` after a blur/`change`:

```
fill only  -> SCORE 0
fill + Tab -> SCORE 1
type + Tab -> SCORE 1   (response value = "refractie")
```

- **Consequence**: a candidate who types the correct answer and submits **without leaving the field** scores 0. Worth confirming against the real delivery flow — if the player submits on a button that blurs first, it is masked; if not, it is a live scoring bug.
- **Test handling**: the interaction helper always commits with a `Tab` after typing, and this is documented at the call site so it is not mistaken for incidental ceremony.

## 5. The e2e suite tests a schema the app does not ship — **open** (structural)

Every `*.regression.stories.ts` hand-builds `new Schema({...prosemirror-schema-basic, ...descriptor.nodeSpecs})` and states *"No ProseKit imports."* The shipping editors are ProseKit-based (`packages/prose-extensions/src/prosekit/basic.ts`). Consequences:

- The base schema every real editor uses is covered by **no test**.
- Changing real plugin/schema wiring does not flow into the tests — they keep passing against their own private stack.

**Follow-up**: rebuild the harness on the real ProseKit extension set, or add a parallel ProseKit-based suite. Tracked as the largest remaining coverage gap.

## 6. Snapshot tests are not a true roundtrip — **open**

The suite asserts `export(import(source)) == frozen_snapshot`, never `import(export(x)) == export(x)`. A bug that loses data symmetrically stays green forever and gets baked into the snapshot on the next `-u`.

Known latent example: `ITEM003.xml` declares **two** accepted answers (`breking`, `refractie`); the frozen `ITEM003-editor.xml` retains only **one**. The alternate answer is already lost at generation 1 and the snapshot has frozen that loss.

**Follow-up**: the planned `roundtrip-stability.ts` fixpoint assertion.

## 7. `roundtripAssociate` is dead in the real import path — **closed, deleted**

`packages/prose-qti/src/qti3-item-import/roundtrip-associate/index.ts` was not exported from that directory's `index.ts`, had no `package.json` subpath, and was absent from `defaultRoundtripTransforms`. ITEM017 (the associate fixture) was handled by the generic `roundtripInteractions` fallback instead. The finding offered two ways out — wire it in or delete it — and deletion is what happened: it went with the rest of the editor's associate support.

## 8. Ten package stories are orphaned by a commented-out glob — **open**

`.storybook/main.ts` lines 9–14 comment out the `packages/*` and `apps/*/src` story globs, so 10 story files under `packages/prose-qti/src/components/` never build or run — including **6 with real `play` interaction tests**.

Note: those `play` functions predate the "stories render, tests interact" rule now in `AGENTS.md`. Reviving them means **porting their assertions into `*.browser.test.ts`**, not re-enabling `play`.

Also found while assessing revival: `packages/prose-qti/src/components/order/interaction-order.stories.ts` passes `correct-response='["choice-b","choice-c","choice-a"]'`, but `qti-order-interaction.ts:134` parses with `.split(',')` and has **no JSON fallback** (unlike match and gap-match, which do). That story is broken against the current component.

## 10. e2e stories rendered an unstyled editor — **fixed**

The regression stories imported only `prosemirror-view/style/prosemirror.css`. The shipping editors load two more (`apps/qti-example-editor/src/app.css`, and the extracted editor app's own `src/style.css`):

```css
@import '@qti-components/theme/item.css';
@import '@citolab/prose-qti/core-css.css';
```

Without them the interaction controls computed to **0×0**:

```
before: rect=0x0    display=flex  visibility=visible  opacity=1   (host 1280x50)
after:  rect=16x16  display=grid  visibility=visible  opacity=1   (host 109x66)
```

Two consequences, both bad:

1. **Real pointer events could not click the control** — Playwright correctly refuses to click a zero-area element. The old tests only worked because a *synthetic* `element.click()` ignores geometry entirely. This is precisely the divergence the "no synthetic events" rule exists to prevent: the suite was asserting against a layout that no user ever sees.
2. The stories were exercising an editor styled differently from the shipping app, so any layout-dependent behaviour was untested.

**Resolution**: all 17 stories now import the same two stylesheets as the real editors.

## 11. Vite warns about fixture imports on every test run — **accepted**

Every run prints:

> Assets in public directory cannot be imported from JavaScript. … use `/src/qti/kennisnet/ITEM001.xml?raw`

The fixtures live in `public/qti/kennisnet/` and are imported via the `@qti-editor/example-items` alias with `?raw`. It works, but the warning is noise on every run and the guidance suggests the fixtures belong under `src/`. Low priority; worth tidying when the fixture layout is next touched.

## 12. `qti-inline-choice-interaction`'s listbox exposes only its placeholder — **upstream** (`@citolab/qti-components`)

Refines finding #3. Inline-choice is the **only** interaction with real combobox semantics:

```html
<button part="trigger" aria-haspopup="listbox" aria-expanded="false" popovertarget="…">
<div part="menu" role="listbox" popover="auto">
  <button role="option" part="option option-prompt option-selected" aria-selected="true">
    <span part="option-content">kies het juiste antwoord…</span>
  </button>
  <slot></slot>          <!-- the real choices land here -->
</div>
```

The placeholder is a proper `role="option"`. The three real choices are slotted `<qti-inline-choice tabindex="-1">` elements carrying **no role**. So the listbox advertises exactly **one** option — the placeholder — and none of the actual answers:

```
after trigger click: 1 option -> {text="kies het juiste antwoord…"}
```

- **Verified not an editor bug**: the original `public/qti/kennisnet/ITEM006.xml` renders identically to the exported snapshot, so the export is faithful and the gap is entirely in the component.
- **Consequence**: a screen-reader user opening this dropdown hears one option, the placeholder. This is more severe than the missing roles in #3 because the element *claims* listbox semantics and then under-reports its contents.
- **Fix**: give the slotted `qti-inline-choice` elements `role="option"` + `aria-selected`, and set `aria-activedescendant` on the trigger.
- **Test handling**: options are clicked by text after opening the popover.

## 13. Harness re-parented siblings of self-closed elements — **fixed**

`mountQtiRuntime` injected the item XML into an HTML `srcdoc`. HTML has no self-closing syntax for non-void elements, so the parser read

```xml
<qti-extended-text-interaction response-identifier="RESPONSE" expected-lines="5"/>
<qti-rubric-block use="scoring" view="scorer">…</qti-rubric-block>
```

as an interaction that **contains** the rubric block. The runtime then hid the whole subtree (correctly — `view="scorer"` is marker-only content), taking the candidate's `<textarea>` with it. `getByRole('textbox')` found 0 elements; `includeHidden: true` found 1.

- **Not a product bug**: the rubric block is a sibling in both `public/qti/kennisnet/ITEM005.xml` and the export. Self-closing empty elements is valid XML.
- **Resolution**: the harness now rewrites `<qti-foo … />` to `<qti-foo …></qti-foo>` before injection, for hyphenated (custom) elements only — real void elements like `<img/>` must keep their form.
- **Worth noting**: this is the same hazard `packages/prose-qti/src/components/shared/roundtrip-xml-to-pm.ts` already documents and works around for `qti-gap`. Any consumer that feeds the editor's XML output to an **HTML** parser will hit it. If items are ever delivered that way, the export should emit explicit closing tags.

## 14. Pointer-drag cannot be driven by Playwright — but a keyboard path exists — **partly resolved**

> **Correction.** This entry first claimed drag interactions could not be driven at all. That was wrong: `drag-drop-core.mixin.ts` implements a full keyboard placement protocol, verified working. Only the *pointer* drag remains undriveable. The tests now use the keyboard path.

**The keyboard protocol** (`packages/interactions/core/src/mixins/drag-drop-observables/drag-drop-core.mixin.ts:509-574`):

| key | effect |
| --- | --- |
| `Space` / `Enter` on a focused draggable | grab it (sets `data-keyboard-dragging`), drop target index = 0 |
| `ArrowRight` / `ArrowDown` | next drop target (wraps) |
| `ArrowLeft` / `ArrowUp` | previous drop target (wraps) |
| `Space` / `Enter` / `Tab` | drop at the current target, then `saveResponse()` |

Drop targets are `[...trackedDroppables, ...trackedDragContainers]`. Verified end to end against ITEM013.

**Pointer drag still cannot be driven.** `locator.dropTo()` and `userEvent.dragAndDrop()` both hang on Playwright's actionability check ("waiting for element to be visible and stable"), even though the element measures as stable across six consecutive frames with zero running animations. Note the mixin filters `pointerdown` on `e.isTrusted` (line 357) — CDP events *are* trusted, so that is not the cause; the blocker is upstream of the component, in Playwright's own pre-click checks.

- **Consequence**: the keyboard placement path is covered; the mouse path is not. A regression that broke only pointer dragging would still pass.
- **Follow-up**: worth a separate investigation into why Playwright refuses to act on these elements (candidate: the hit-target check against a shadow-DOM overlay or the `touch-action: none` container).



order, match and gap-match use a **pointer-based** drag implementation (`qti-draggable="true"`, `cursor: grab`, `touch-action: none`, `qti-droppable="true"` on the targets). Neither `locator.dropTo()` nor `userEvent.dragAndDrop()` engages it — both hang and time out:

```
frame.dragAndDrop: Timeout 59557ms exceeded.
  - locator resolved to <p>Hypothese formuleren</p>
  - attempting move and down action
    - waiting for element to be visible and stable
```

The element is **not** actually unstable — measured directly, its box is identical across six consecutive animation frames, with zero running animations:

```
rect samples: 8.0,50.0 180.6x68.0 | (×6, identical)
animations: 0   computed transition=all animation=none
```

Click-to-place does not work either: clicking a choice focuses it (`activeElement = QTI-SIMPLE-CHOICE`) but stages nothing, and a follow-up click on a drop region times out.

- **Consequence**: ITEM007–010, ITEM013–015 and ITEM017 still stage responses through `updateResponseVariable`, bypassing the UI. Their scoring is well covered (correct / incorrect / partial), but **the drag gesture itself is untested** — a regression that broke dragging entirely would not fail any test.
- **Next steps to try**: (a) a manual `pointerdown` → `pointermove`×N → `pointerup` sequence at the CDP level (vitest does not expose `page.mouse`, so this may need a custom locator or a Playwright escape hatch); (b) check whether the components expose a keyboard placement affordance — the order choices carry `tabindex="0"`, which suggests one was intended; (c) if neither, adding an accessible keyboard path upstream would make these testable *and* usable without a mouse.
- This is the single largest remaining gap in the interaction suite.

## 15. Associate export downgrades `base-type="pair"` to `"identifier"` — **moot, associate removed** (scoring bug)

Kept because the bug is real and was never fixed — it is waiting for whoever restores associate, and
the tests that pinned it are in the archive rather than in the repo. Nothing in the editor can hit it
today: qti-associate-interaction is gone from the schema, the descriptor registry, the insert menu
and the corpus.

Found by adding a reversed-pair scoring test to ITEM017.

```
source  (public/qti/kennisnet/ITEM017.xml):
  <qti-response-declaration identifier="RESPONSE" cardinality="multiple" base-type="pair">
export  (ITEM017-editor.xml):
  <qti-response-declaration identifier="RESPONSE" cardinality="multiple" base-type="identifier">
```

A QTI `pair` is **unordered**: `A O` and `O A` denote the same association. Downgraded to `identifier`, the values become opaque strings and only the exact authored order matches.

- **Consequence**: a candidate who associates Obelix→Asterix scores 0 where Asterix→Obelix scores 1. The association is symmetric in the question but not in the scoring.
- **Secondary**: `A O` contains a space, which is not a valid QTI identifier — so the exported declaration is questionable on its own terms.
- **Why it hid**: the previous test staged only the exact correct strings, so the distinction never arose. This is the clearest example of why correct-*and*-incorrect assertions matter.
- **Was pinned by**: two tests in `item017-qti-associate-interaction.regression.browser.test.ts` — one on runtime scoring, one asserting the exported `base-type` directly. Both live in the removal archive; restore them with the interaction and flip them when fixed.
- **Where to look**: the associate composer metadata / `composeAssociateInteractionElement`, plus `roundtripAssociate` (finding #7 — deleted at the same time).

## 9. `schema:check` and `typecheck` were not enforced — **fixed, then obsolete**

`pnpm schema:check` existed specifically to catch drift between `schema/content-model.json` and the generated model, and was never wired into CI. Likewise three packages define `typecheck` scripts that nothing ran. Both were made CI steps.

`schema:check` is since **gone**, along with the generated content model it checked. That export existed for out-of-process consumers who never arrived; the conversion runs in Node now and callers build the real schema with `createQtiSchema()`. What remains in `schema/` runs as ordinary browser tests. The `typecheck` half of this finding stands.

A single root `tsc -p tsconfig.json` is **not** viable (161 errors from `apps/*` compiler-option conflicts — missing `jsx`, duplicate `HTMLElementTagNameMap`); typechecking fans out per project instead.

## 16. Three unscoped parse rules let nodes escape their intended context — **fixed**

Found while removing `qti-layout-*` wrappers from QTI-Coco's sample items — the wrappers had been masking all three. Any item body not wrapped in a layout div already hit the first two:

1. `qtiSimpleAssociableChoiceParagraph`'s parse rule was a bare `{ tag: 'p' }`, unlike its sibling `qtiSimpleChoiceParagraph` (`context: 'qtiSimpleChoice/', priority: 60`). It matched **every** `<p>` in the document, and ProseMirror synthesises whatever parent a matched node needs — so ordinary prose came back wrapped in a stray drag-and-drop answer chip. Four visible symptoms traced to this one line: chips around plain paragraphs, rubric text escaping its block, an empty feedback box on ITEM016, and gap-match gaps rendering 80×0 because the paragraph holding them was hoisted out of the interaction that sizes them.
2. `imgSelectPoint`'s rule matched **every** `<img>`, so any illustration anywhere in the document became the select-point interaction's clickable canvas and rendered at container width.
3. A different but related mistake in a content expression, not a parse rule: an emptied document refilled itself with a rubric block containing an empty table. `doc` was `content: 'block+'` and `qtiRubricBlock` was `content: 'richtext+'`; ProseMirror fills an empty node via `ContentMatch.defaultType` — the first edge of the expression — and for a bare group reference that's whichever node registered first in the group (`qtiRubricBlock` and `table` respectively). Naming `paragraph` first in both (`'(paragraph | block)+'` / `'(paragraph | richtext)+'`) makes it the filler without changing the accepted node set.

- **Consequence**: any editor content outside a `qti-layout-*` wrapper was at risk of silently misrendering; this was hidden in the existing regression corpus because every fixture happened to use layout divs.
- **Resolution**: scoped both parse rules — `qtiSimpleAssociableChoiceParagraph` to `context: 'qtiSimpleAssociableChoice/', priority: 60` and `imgSelectPoint` to `context: 'qtiSelectPointInteraction/', priority: 60` — matching the pattern their siblings already used. Rebuilt the `doc` node spec directly (`defineQtiDoc()` in `packages/prose-extensions`) rather than patching `defineDoc()` a second time, since a second `defineNodeSpec({ name: 'doc', … })` does not win the merge and `content` silently stays `block+` — the same trap already documented for paragraph's group.
- **VRT**: item016's baseline was re-blessed for an unrelated, coincident upstream change (the `@qti-components` catalog pin moved to `9a2532b`, which stops the select-point marker painting its prompt text via an inherited `color`) — a 0.454% diff confined to the prompt line.
- **Not fixed here**: the `image` node is block-level while QTI's XSD requires `img` inside a block, and the node spec has no `alt` attribute, so alt text is destroyed on every round trip. Needs a design decision, not a scoped selector. Recorded in `plans/archive/prose-qti-parse-rules-and-image-roundtrip.md`.

## 17. Every interaction's shadow tree rendered taller than its content — **fixed**

Measured on `qti-hottext-interaction`: a 181px box around 60px of text.

The extra height was lit's own template formatting. Newlines and indentation between elements in a component's `render()` become real text nodes in its shadow root. Under `white-space: normal` they collapse to nothing, which is why they're normally invisible — but ProseMirror sets `white-space: break-spaces` on `.ProseMirror` so authors' typed spaces survive, and `white-space` is inherited across the shadow boundary, so every one of those stray nodes became a line box.

- **Resolution**: a shared `editorWhiteSpace` reset (`packages/prose-qti/src/components/shared/styles/white-space.ts`), applied per-component like `boxSizing` already is — a shadow tree has to opt in, since a rule in the document can't reach across the boundary on its own. Two rules, both load-bearing: `:host { white-space: normal }` collapses the stray template nodes, and `::slotted(*) { white-space: break-spaces }` puts the author-facing behavior back, because slotted content inherits from the host in the *light* tree and would otherwise silently collapse typed double spaces.
- **Scope**: only `prose-qti`'s editing components changed. The runtime elements in `@qti-components/*` are untouched — a player still renders the XML's own indentation, which is correct there.
- **VRT**: five baselines re-blessed, all shrinking as the phantom space goes (item011 1618px → 1022px, item012 366 → 194, item013 502 → 354, item014 702 → 554; item002 keeps its frame and compacts internally). Content compared old against new before blessing.

## 18. Pasting from Word could duplicate or overwrite images — **fixed**

Word (and Excel, PowerPoint, Outlook) put two things on the clipboard on copy: the real `text/html` content, and a single PNG rendering of the whole selection, meant as a fallback for paste targets that cannot read HTML. `getClipboardImageFiles` in `paste-semantic-html/semantic-paste-plugin.ts` treated that PNG as image content unconditionally, which surfaced as two separate bugs:

- **Duplicate images**: the function read both `DataTransfer.items` and `.files` and deduplicated with a `Set<File>`, on the assumption that the same clipboard image would be `===` across both. It isn't — Blink builds `files` by calling `getAsFile()` on each file item, and for a clipboard-sourced item that mints a NEW `File` object every call. The identity check never matched, so the fallback PNG was inserted twice. A synthetic `DataTransfer` built in a test caches a real `File` on that call, so this bug is invisible to any test that builds its own clipboard rather than driving a real paste.
- **Overwritten images**: a paste containing one real embedded `<img>` alongside the fallback PNG had the PNG hydrate the image node too, so the first real figure in a mixed paste got replaced by a screenshot of everything around it.

- **Resolution**: the fallback PNG is now only treated as content when there is no usable HTML, or the HTML's own images are all unloadable (e.g. Word's `file:///...clip_image001.png` paths) and match the clipboard images one-for-one. An embedded, loadable `<img>` in the pasted HTML is always kept as-is.
- **Where to look**: `packages/prose-extensions/src/prosemirror/paste-semantic-html/semantic-paste-plugin.ts`, pinned by `semantic-paste-plugin.browser.test.ts`.

## 19. Gap cursor between two block interactions had no writable space, then opened the wrong node — **fixed**

Two bugs stacked on top of each other in `qti-layout-row`-nested interactions (imported side-by-side content) and, more generally, anywhere the schema's `block` group has more than one textblock.

- **No gap cursor at all**: `qtiLayoutDivNodeSpec` admits `block+`, which should make the collapsed space between two interactions a legitimate cursor position — but `prosemirror-gapcursor` decides by reading `contentMatchAt(index).defaultType` and asking whether *that* is a textblock. `defaultType` is the first admitted type with no required attributes, which for `block+` resolved to `qtiItemDivider`, not a textblock. The heuristic said no at every position between two interactions. Fixed by setting `allowGapCursor: true` explicitly on the node spec, which is the library's override for when the caller knows better than the heuristic. (The content is now `(paragraph | block)+`, which makes `defaultType` a paragraph as well; the override stays explicit.)
- **Wrong node when typing**: fixing reachability alone surfaced the second bug. Typing at a gap cursor goes through ProseMirror's default `replaceRange`, which wraps the bare text using `findWrapping(schema.nodes.text)` — a breadth-first search that returns the shortest wrapping. Every textblock in the `block` group is depth one, so they all tie, and the tie is broken by schema registration order, an implementation detail of extension union order. Measured order in this schema: `qtiSimpleChoiceParagraph, qtiPromptParagraph, heading, paragraph` — so typing between two interactions produced a `qtiSimpleChoiceParagraph` loose at item-body level, not a `paragraph`.
- **Resolution**: `defineGapCursorParagraph()` (`packages/prose-extensions/src/prosekit/gap-cursor-paragraph.ts`), added to `defineBasicExtension()`, claims the keystroke via `handleTextInput` before the default handling runs and names `paragraph` outright, so no future schema change can shift the tie-break again.
- **Where to look**: `packages/prose-extensions/src/prosekit/gap-cursor-paragraph.ts` and `gap-cursor-paragraph.browser.test.ts`; the layout-div side is `packages/prose-qti/src/schema/qti-layout-div.ts`.

## 20. Five interaction-internal nodes could be inserted loose at item-body level — **fixed**

`qtiGapText`, `qtiPromptParagraph`, `qtiSimpleChoiceParagraph`, `qtiSimpleMatchSet` and `qtiSimpleAssociableChoice` carried `group: 'block'` alongside their real home (named directly in their parent interaction's content expression). `block` means "may appear in an item body", so this made all five candidates for `ContentMatch.defaultType`, `defaultBlockAt` and `findWrapping` — every one of ProseMirror's own-initiative "what goes here?" lookups, all of which resolve ties by group registration order rather than intent. `qtiGapText` registered early enough to win: pressing `Enter` inside an item body inserted a gap-match answer chip (`<qti-gap-text/>`) loose at the top level, which is not valid QTI.

- **Resolution**: all five nodes now declare no `group` at all, matching the existing convention already used by `qtiPrompt`, `qtiSimpleChoice` and `qtiSimpleAssociableChoiceParagraph`. They are reachable only by being named in their parent's content expression, which is also the only place they are legal. Pinned by `packages/prose-qti/src/schema/block-group.browser.test.ts`, which asserts the `block` group's exact node-name membership rather than deriving it — whether a node belongs in an item body is a judgment about the QTI format, not something the schema graph can answer on its own.
- **Not fixed by this**: `imgSelectPoint` (named by `qtiSelectPointInteraction`) stays in `block qtiMedia` — it is an atom, so it cannot win `defaultBlockAt`, but it can still win `defaultType`. Recorded as a known gap in the test itself rather than silently left out.
- **Migration**: this narrows the schema, so a document that already had one of these nodes loose at item-body level is now invalid rather than merely odd. Hosts that persist documents need to migrate them; that ladder lives in the extracted `qti-editor-full-assessment` repository, not here.
- **Where to look**: `packages/prose-qti/src/schema/create-qti-schema.ts` ("The block group" section) and `block-group.browser.test.ts`.

## 21. Pasting a copy of a choice, prompt or associable choice split its interaction in two — **fixed**

`qtiSimpleChoice`, `qtiPrompt` and `qtiSimpleAssociableChoice` each hold exactly one child block, and their `parseDOM` context guards (added for finding 16) read `context: 'qtiChoiceInteraction/'` — "the immediate parent is the interaction". That is true when parsing a whole item body, but never true for a paste: `ParseContext.matchesContext` resolves against the node the cursor is actually in (`qtiSimpleChoiceParagraph`, one level deeper), not the interaction, so the guard never matched a paste. A pasted `<qti-simple-choice>` — including one copied out of this same editor — fell through to the plain `paragraph` rule instead, lost its identifier, and produced a block legal in neither the choice nor the interaction. ProseMirror's fitter then closed out of both and reopened the interaction for the remainder, splitting one interaction into two that shared a `responseIdentifier` until the composer's duplicate guard renamed one at save time. Fixing the guard alone was not enough: a multi-block paste still has nowhere to put a second block, and the fitter still invents a fresh single-child container with the schema-default identifier when it needs a slot.

- **Resolution**: the context guards on all three node specs were widened from `/` (immediate parent) to `//` (ancestor at any depth), which is what a cursor position can actually satisfy — see the notes on `qti-simple-choice.schema.ts`, `qti-simple-choice-paragraph.schema.ts` and the associable-choice equivalents. `qtiPasteRescuePlugin` (`packages/prose-qti/src/schema/paste-rescue.ts`, opt-in — documented for consumers under "QTI Base Schema" on the site) then rewrites a multi-block paste into that slot instead of letting the fitter split it: a repeating slot (`qtiSimpleChoice+`) gets one sibling per pasted block with a real identifier carried across; a non-repeating slot (`qtiPrompt?`) gets every block joined into the one it has.
- **Where to look**: `packages/prose-qti/src/schema/paste-rescue.ts` and `paste-rescue.browser.test.ts`; the guard widening lives in each affected node's `.schema.ts`.

## 22. Promptless choice interactions showed no remove (`×`) affordance — **fixed**

`qtiChoiceInteraction`'s content expression is `qtiPrompt? qtiSimpleChoice+` — the prompt is optional — but `choice-decorations.ts`'s `buildDecorations` counted choices as `node.childCount - 1`, assuming a prompt was always the first child. Most Kennisnet items in the regression corpus import their choice interactions without a `qti-prompt`, so a real two-choice interaction was undercounted as having one choice, which is at-or-under the "nothing left to remove" floor — every choice's × affordance was suppressed.

- **Consequence**: an author working on one of these (the common case, not an edge case) could add choices but never remove one through the built-in decorator.
- **Resolution**: count `qtiSimpleChoice` children directly instead of inferring the prompt's presence from the total. See `choice-decorations.ts`.
- **Pinned by**: two new cases in `choice-decorations.browser.test.ts` — a promptless two-choice interaction shows two ×; a promptless single choice shows none.

## 23. `pmToQti3` exported assessment items libxml rejected for an undeclared `xsi` prefix — **fixed**

`buildAssessmentItemXml` (`packages/prose-qti/src/core/composer/index.ts`) sets `xsi:schemaLocation` via `setAttributeNS`, which is enough in a browser: `XMLSerializer` notices the namespaced attribute and adds the matching `xmlns:xsi` declaration on its own. The Node serializer behind `pmToQti3` (`@citolab/prose-qti-node`, no browser `XMLSerializer` involved) does not do that inference, so the exported document carried `xsi:schemaLocation` with no `xmlns:xsi` declaration anywhere. libxml then rejected the export with "namespace prefix xsi for schemaLocation is not defined" before validation ever reached the XSD.

- **Why it only showed up in Node**: browser-side export and the roundtrip regression suite (which reads the DOM back rather than validating raw serialized bytes with libxml) never exercised the code path that cares whether the declaration is literally in the string.
- **Resolution**: declare `xmlns:xsi` explicitly with `setAttributeNS('http://www.w3.org/2000/xmlns/', 'xmlns:xsi', XSI_NS)` before setting `xsi:schemaLocation`, so both serializers emit an identical, self-contained document.
- **Where to look**: `packages/prose-qti/src/core/composer/index.ts`.

## 24. `qti-inline-choice-interaction` kept its focused look after the dropdown closed on an outside click — **fixed**

`QtiInlineChoiceInteraction` renders with `delegatesFocus: true`, so its trigger `<button>` stays the shadow root's active element once clicked. The base `InteractionPanel` mixin (`components/shared/mixins/interaction-panel.ts`) only auto-closes an open panel on an outside `pointerdown` when `shouldClosePanelOnOutsidePointerDown()` is true, which by default is false while the host sits inside a ProseMirror surface — so inline-choice previously relied on that default and left the dropdown (and its focused styling) open when authoring.

- **Resolution**: `qti-inline-choice-interaction.ts` now overrides `shouldClosePanelOnOutsidePointerDown()` to always return `true`, and adds `onPanelOpenChanged()` to blur both the shadow root's active element and the host itself whenever the panel closes, so the trigger does not retain its focused appearance after an outside click.
- **Where to look**: `packages/prose-qti/src/components/inline-choice/components/qti-inline-choice-interaction/qti-inline-choice-interaction.ts`.

## 25. Mounting `qti-inline-choice-interaction` anywhere but directly under `doc` hangs the tab — **upstream** (`@qti-components/interactions-core`)

Moving the inline-choice dropdown to a native popover (finding context: it now mixes in `MenuAutoSizeMixin` so the trigger stays sized to the widest option without the old in-flow grid layout) surfaced a pre-existing hang in that mixin: mounting the component anywhere other than directly under the ProseMirror `doc` node — a table cell, a blockquote, any nesting — hangs the browser tab.

- **Bisected to**: `shouldAutoSizeMenu()` / `updateMenuWidth()` in `MenuAutoSizeMixin` (`@qti-components/interactions-core`, published — not this repo, so no local fix without a release). Disabling auto-sizing makes the exact same nested mount, click included, run clean.
- **Verified not caused by this repo's own measure-sandbox workaround**: the sandbox exists to stop a *different* loop (measuring slotted light-DOM rows in place re-triggers `slotchange`); this hang reproduces even with that workaround in place, whenever the host itself is nested.
- **Test handling**: `apps/e2e/stories/inline-choice-interaction.stories.ts`'s `InlineChoiceInTable` story needs a nested mount (a table cell) to exercise the popover-escapes-clipping behavior this migration and the earlier `:state(open)`/table-wrapper fix (see the `InteractionPanel` paragraph in `docs/architecture.md`) both target, so it monkeypatches `shouldAutoSizeMenu()` to `false` on the registered class before mounting — scoped to that one story's Storybook tab, not a repo-wide fix. `InlineChoiceInSentence` mounts directly under `doc` and is unaffected, so it is the story that actually exercises auto-sizing.
- **Fix**: needs a release of `@qti-components/interactions-core` with the mixin bug fixed; remove the story's workaround once that lands.
- **Where to look**: `apps/e2e/stories/inline-choice-interaction.stories.ts` (file header and `mountTableEditor`).

## 26. The generic interaction decorator overwrote `qti-inline-choice-interaction`'s own `anchor-name` — **fixed**

`qti-inline-choice-interaction`'s dropdown popover (finding 25's `MenuAutoSizeMixin` migration) anchors itself to its trigger element via CSS anchor positioning, which needs `anchor-name` set on that same element. `createInteractionDecoratorPlugin` (`components/shared/extensions/interaction-decorations.ts`) also writes `anchor-name` — for the floating node-action pill — as an inline style via `Decoration.node`, which lands on the interaction's own custom element when it has no NodeView. An inline style always wins over a `:host` rule, so the decorator's `anchor-name` silently overwrote the popover's, and the dropdown's `anchor()` references resolved to nothing — it opened pinned to the viewport's top-left corner instead of below its trigger.

- **Resolution**: every decorated interaction now installs a NodeView, via the new `createAnchorWrapperNodeViewPlugin` (`components/shared/extensions/interaction-anchor-node-view.ts`), that wraps the interaction's own rendered element in a bare `<div>`/`<span>` with no box of its own. The wrapper — not the interaction's element — is what `Decoration.node` targets, so the decorator's `anchor-name` and wash class land there instead, and the interaction's own `anchor-name` use is never touched. `qti-choice-interaction`/`qti-simple-choice` (choice's own decorator, `choice-decorations.ts`) still write `anchor-name` directly without this wrapper, harmless only because neither has an `anchor-name` use of its own yet.
- **Where to look**: `packages/prose-qti/src/components/shared/extensions/interaction-anchor-node-view.ts`; each interaction's `descriptor.ts` (or, for gap-match and match-tabular, their own hand-written NodeView) wires it in.

## 27. Inserting a table filled every cell with an interaction node — **fixed**

Same trap as finding 16's third bullet, recurring in a different node. ProseKit's table cell content expression is a bare `content: 'block+'`, and QTI interaction nodes are also `group: 'block'`, so `createAndFill()` auto-filling a newly-inserted cell picked whichever `block`-group node sorts first — not `paragraph`. Every table inserted into the editor came out pre-filled with a question in each cell instead of a blank paragraph.

- **Resolution**: `tableCell` and `tableHeaderCell` are now patched to `content: '(paragraph | block)+'` (`packages/prose-extensions/src/prosekit/basic.ts`), naming paragraph first so it wins the fill — the same fix already applied to the empty document in `defineQtiDoc` (finding 16). The accepted node set is unchanged; interactions are still legal content in a cell.
- **Where to look**: `packages/prose-extensions/src/prosekit/basic.ts`; see also [prosekit-divergences.md](prosekit-divergences.md)'s `doc` and `tableCell`/`tableHeaderCell` sections for the underlying `ContentMatch.defaultType` mechanism.

## 28. New "clear formatting" command silently no-op'd on an ordinary selection — **fixed**

`clearFormattingInRange`'s (`packages/prose-extensions/src/prosemirror/clear-formatting/clear-formatting.ts`) first version only dissolved a wrapper or reset a textblock when the passed range reached the node's own outer position (`pos`/`pos + nodeSize`). A wrapper's immediate child is usually itself a non-leaf node — `blockquote`'s child is a paragraph, a list-item's child is a paragraph too — so `pos + 1` only reaches that child's opening delimiter, not its text. A selection produced by clicking into a blockquote and selecting its line, or triple-clicking a heading, never reaches past that structural delimiter, so it never satisfied the containment check: "select this quote's text and clear formatting" silently did nothing. Every test written against the function up to that point happened to select the whole document (`apply(doc, 0, doc.content.size)`) with the wrapper as the document's first child, which trivially satisfied the check and masked the bug.

- **Resolution**: containment is now checked against the innermost position a text selection can actually reach — `firstReachablePos`/`lastReachablePos` step inward from `pos`/`pos + nodeSize` through every non-leaf, non-text child. A regression case pins a heading preceded by a sibling (so its own start position is `> 0`) selected only by its own text, which the old whole-document-selection tests could not have caught.
- **Where to look**: `packages/prose-extensions/src/prosemirror/clear-formatting/clear-formatting.ts` (`firstReachablePos`, `lastReachablePos`); `clear-formatting.browser.test.ts` for the regression cases.

## 29. Semantic paste recursed forever on a typed list marker sitting in a span — **fixed**

A Word line such as `<p><span>– eerst uit te leggen</span></p>` or `<p><span>1. Wat is rood?</span></p>` made `makeHtmlSemantic` (`packages/prose-extensions/src/prosemirror/paste-semantic-html/semantic-paste-plugin.ts`) recurse without end: the marker text lived inside the `<span>`, so `getListInfo`'s re-detection pass on the newly-built `<li>` still read the paragraph's own `textContent` as starting with the marker and wrapped it in a list again, forever. In practice this meant any Word document with a dash or a typed "1. " line threw on paste and inserted nothing.

- **Resolution**: `stripLeadingTextMarkerFromTree` now strips the marker by walking the element's text nodes (via `TreeWalker`), so it comes out whether the marker sits in the paragraph's own text, inside a `<span>`, or split across two inline nodes (`<span>1.</span> foo`) — not just when it's a leading substring of `innerHTML`.
- **Also fixed, same change**: list detection (`isListParagraphCandidate`) now only matches a `<p>`, or a `<div>` with no block-level children (a Word line, not a wrapper). Previously anything whose text started with a marker could become a list — a table cell (`<td>1. Amsterdam</td>`), a heading (`<h2>1. Inleiding</h2>`, including Word's numbered headings via `mso-list`), and a `<blockquote>` were each being replaced by an `<ol>`/`<ul>`, and a wrapper `<div>` (Word's `WordSection1`) folded all its paragraphs into a single list item instead of leaving them as siblings.
- **Where to look**: `packages/prose-extensions/src/prosemirror/paste-semantic-html/semantic-paste-plugin.ts` (`isListParagraphCandidate`, `stripLeadingTextMarkerFromTree`), pinned by `semantic-paste-plugin.browser.test.ts`.

## 30. `qti-gap-text` dropped `match-max` at its default, making every exported gap-match item schema-invalid — **fixed**

`qtiGapText`'s `toDOM` (`packages/prose-qti/src/components/shared/components/qti-gap-text/qti-gap-text.schema.ts`) only wrote `match-max` above 1. `match-max` is a required attribute on `qti-gap-text` in the QTI 3.0 XSD, so every item exported with a gap text at the default of 1 was schema-invalid. Writing it conditionally also broke the unlimited case: `match-max="0"` (the chip may fill any number of gaps) was dropped on export and came back as `1` (single-use) on the next import, so a chip meant for several gaps could then be placed only once — a silent authoring-state loss on roundtrip, not just a validity gap.

- **Resolution**: `match-max` is now written unconditionally, matching `qti-simple-associable-choice`, which already always writes it.
- **Where to look**: `packages/prose-qti/src/components/shared/components/qti-gap-text/qti-gap-text.schema.ts`; `qti-gap-text.schema.browser.test.ts` for the write-at-every-value and parse→serialize round-trip cases.

## 31. Drag-drop match paints a source on the wrong side when a target shares its identifier — **open**

QTI wants a choice identifier unique within the item, but the XSD cannot enforce it (`IdentifierDType` is an `xs:NCName`, not an `xs:ID`), and imported match tables do reuse identifiers across the two `qti-simple-match-set`s (rows `1 2 3`, columns `1 2`). `QtiMatchInteractionEdit.publishCorrection` now keeps the identifiers per set, so the answer key of such an item is no longer pruned, in either mode. What is still wrong is the drag-drop (chips) painting.

- **Cause**: each `qti-simple-associable-choice` asks `correction.roleOf(this.identifier)` for its own role (`syncFromCorrection`). `roleOf` has one answer per identifier, and the target set is filled last, so a source whose identifier a target also uses is told it is a `drop`: it is painted as a drop zone, and shows the chips linked to the target of the same name.
- **Not affected**: tabular mode (no chips, the choices are the grid's headings), and the drag-drop controller's own match-max lookups (`getSourceMatchMax` / `getTargetMatchMax` in `match-drag-drop.ts` query their own set).
- **Fix**: resolve the role per element (which set the choice sits in) rather than per identifier. That changes the shared `CorrectionState.roleOf` contract that gap-match and order also implement, so it was left out of the answer-key fix.
- **Test handling**: `qti-match-interaction.browser.test.ts` pins only the answer key in drag-drop mode, not the painting.
- **Where to look**: `packages/prose-qti/src/components/match/components/qti-match-interaction/qti-match-interaction.ts` (`publishCorrection`); `packages/prose-qti/src/components/shared/components/qti-simple-associable-choice/qti-simple-associable-choice.ts` (`syncFromCorrection`).

## 32. XML comments and processing instructions in `qti-item-body` became visible paragraphs on import — **fixed**

`roundtripXmlToPm`'s `importXmlAsHtml` (`packages/prose-qti/src/components/shared/roundtrip-xml-to-pm.ts`) rebuilds the item body's XML tree as HTML node by node before handing it to ProseMirror's `DOMParser`. Every non-element node was rebuilt as a text node, with no check on `nodeType`, so a comment such as `<!-- author note -->` between or inside paragraphs came back as its own paragraph of literal text, and a processing instruction like `<?editor hint?>` did the same inline. Because the editor then treats that text as ordinary content, exporting the item wrote the comment's text back as `qti-item-body` content — a one-way turn of authoring metadata into scored/displayed text.

- **Resolution**: `importXmlAsHtml` now returns `Node | null` and only text and CDATA sections become text nodes; comments and processing instructions return `null` and are skipped by their parent's append loop.
- **Where to look**: `packages/prose-qti/src/components/shared/roundtrip-xml-to-pm.ts` (`importXmlAsHtml`); `roundtrip-xml-to-pm.browser.test.ts` for the comment-between-blocks, comment-inside-a-paragraph, processing-instruction, and CDATA-still-text cases, plus the export-side assertion that the comment text never reappears.

## 33. A table of gaps inside `qti-gap-match-interaction` is moved out of the interaction — **open**

Found on 1EdTech's conformance item `gap-match-example-2.xml` (Q6, in `apps/e2e/stories/fixtures/qti-conformance/`). `qtiGapMatchInteraction` is `qtiPrompt? qtiGapText+ paragraph+`, so the item's `<div><table>` holding the eight `qti-gap`s cannot be placed inside the interaction: the parser closes the interaction and puts the table after it. The exported item has an interaction with gap texts and no gaps, and gaps outside any interaction. This is not new and not about MathML: it happens on `main` too.

- **Test handling**: `apps/e2e/stories/mathml-conformance.browser.test.ts` pins it as `test.fails('keeps the gaps inside the interaction')`, which flips to a failure once the content model admits it.
- **Fix**: widen the interaction's content to the block content QTI allows there (tables, divs, lists), with `paragraph` still named first so the filler does not change.

## 34. Formulas in interaction text: the edit components show text where the runtime shows MathML — **partly fixed**

`qti-inline-choice`, `qti-hottext` and `qti-gap-text` now hold a `mathml` node. Each renders its content through a `<slot>`, so the formula shows as MathML where it sits. Two places in the edit components copy text instead of nodes:

- The `qti-inline-choice-interaction` trigger showed the correct choice's `textContent` (½ as "12"). **Fixed**: for a choice that holds a `<math>`, it now renders copies of the choice's nodes, as the runtime's trigger does.
- A filled `qti-gap` in the gap-match edit view labels its chip with the dragged gap text's `textContent` (`CorrectionState.labelOf` returns a string), so a formula chip reads as its digits. **Open**. Fixing it means changing the correction context's label from a string to content, which every drop-target consumer reads.
- Playwright's text engine does not match the text of a MathML formula (`getByText('a=c')` and a whitespace-tolerant pattern both time out in the runtime iframe), so the Q12 runtime test selects the choice by `identifier`.

## 35. A table caption is carried and exported, but neither shown nor editable — **open**

`tableCaptionSpec` (`packages/prose-extensions/src/prosemirror/html-schema/table-caption.ts`) keeps a `<caption>` as the table node's `caption` attribute and writes it back from `toDOM`. An editor that renders tables with prosemirror-tables' `columnResizing` plugin — ProseKit's `defineTable()` installs it, and so does the example editor — never calls that `toDOM`: its `TableView` builds the `<table>` itself. The caption therefore survives import and export but is not on screen while editing, and there is no UI to change it. Markup inside a caption (`<em>`, a link) is flattened to its text on import; `findUnrepresentableElements` reports each such element (`data.insideSkipped: 'caption'`), so the loss is visible.

- **Fix**: a `TableView` subclass that renders the caption, or an attributes-panel field for it in the host. Neither is in this repo.
- **Where to look**: `packages/prose-extensions/src/prosemirror/html-schema/table-caption.ts`; `packages/prose-qti/src/schema/table-caption.browser.test.ts`.

## 30. `formatXml` breaks lines inside inline content, so nested marks gain a marked space — **open**

`formatXml` (`packages/prose-qti/src/core/composer/index.ts`), which `pmToQti3` / `exportItemXml` run by default, inserts a newline between *any* two adjacent tags: `<p><strong><b>a</b></strong> c</p>` is written as `<strong>⏎<b>a</b>⏎</strong>`. On re-import that line break is inline whitespace inside `<strong>`, so the space after `a` comes back **inside** the strong mark — a second round trip is not equal to the first. Found while pinning the phrasing marks' round trip (`packages/prose-qti/src/schema/phrasing-marks.browser.test.ts`), but it already happens to `<strong><em>…</em></strong>`.

- **Test handling**: the phrasing-marks stability test exports with `{ format: false }` and says why; the per-mark tests ignore whitespace-only text.
- **Fix**: `formatXml` should not indent inside mixed content (any element with a non-whitespace text child), or the export should skip formatting the item body.

## 31. The two schemas nest `em` and `strong` in opposite orders — **open**

A plain `Schema` ranks marks in the order its `marks` object lists them; ProseKit ranks a later registration higher. `qtiBasicMarks` lists `em, strong` and `defineBasicExtension` registers `defineEm(), defineStrong()`, so the roundtrip schema writes `<em><strong>x</strong></em>` and the ProseKit schema writes `<strong><em>x</em></strong>` for the same document. The phrasing marks (`code` and `PHRASING_MARK_TAGS`) are registered so both schemas agree on them (see `packages/prose-extensions/src/prosekit/phrasing-marks.ts`); `em` / `strong` were left alone because changing either order changes existing exports.

- **Where to look**: `packages/prose-qti/src/schema/phrasing-marks.browser.test.ts` ("both schemas rank these marks the same").

## 32. The ProseKit base drops `<a>` and `<br>`; the roundtrip schema keeps both — **open**

`createQtiSchema()` takes prosemirror-schema-basic's `link` mark and `hard_break` node. `defineBasicExtension()` has neither: an imported `<a href>` keeps its text and loses the link, and a `<br>` is dropped. Both are QTI 3 phrasing content (`HTMLTextDType`). Found while checking the phrasing marks against the XSD. The `schema-gaps` scan does report both, so the loss is not silent.

- **Why not fixed with the phrasing marks**: hosts add ProseKit's own `defineLink()` / `defineHardBreak()` (named `link` / `hardBreak`, with commands and keymaps), and a second `br` node in the base would make two nodes claim the tag, the way `sub` / `sup` now can (see [prosekit-divergences.md](prosekit-divergences.md)). Adding them to the base needs a decision about those hosts first.
- **Where to look**: `packages/prose-extensions/src/prosekit/basic.ts`; `packages/prose-qti/src/schema/basic-qti-schema.ts`.

## 33. linkedom's `getAttributeNS(XML_NS, 'lang')` returns a plain `lang` — **upstream** (linkedom)

The Node conversion (`@citolab/prose-qti-node`) runs on linkedom. There `getAttributeNS` ignores the namespace: on `<p lang="de">` it returns `de` for the XML namespace's `lang` too, so a reader that used it to find `xml:lang` gave every `lang` an `xml:lang` twin on export (`<p lang="de" xml:lang="de">`). Found by the Node test for content languages; the browser is unaffected.

- **Resolution**: `readGlobalAttr` (`packages/prose-extensions/src/prosemirror/html-schema/global-attrs.ts`) reads the literal `xml:lang` attribute, then looks for an attribute whose `namespaceURI` is the XML namespace, and never calls `getAttributeNS`.
- **Where to look**: `packages/prose-qti-node/src/node-conversion.node.test.ts` ("global attributes on content").

## 36. Under the qti-components 10 theme, `findByShadowRole` names the inline-choice trigger wrongly — **upstream** (dom-accessibility-api)

Theme 3 gives the inline-choice trigger's `[part=value]::before` the content `"\200B" / ""`: a zero-width space with empty alt text, so the trigger keeps its line height when it shows nothing. Playwright honours the alt text and names the button after its value (`hoger`). dom-accessibility-api, which `shadow-dom-testing-library` uses, reads the whole declaration as text and names it `" / "hoger`. Handing that element to `userEvent.click` makes vitest build a locator from that name, which matches nothing, and the click times out. Found when the attributes-panel test from #94 first ran on the qti-components 10 lane.

- **Resolution**: click the trigger through `page.getByRole('button', { name, expanded })`, which Playwright resolves itself, piercing the shadow root.
- **Where to look**: `apps/e2e/stories/item006-qti-inline-choice-interaction.regression.browser.test.ts` ("attributes panel renders qti-inline-choice identifier read-only …").
