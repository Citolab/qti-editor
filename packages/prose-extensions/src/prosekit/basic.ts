import {
  defineBaseCommands,
  defineBaseKeymap,
  defineHistory,
  defineMarkSpec,
  defineNodeAttr,
  defineNodeSpec,
  union,
  type BaseCommandsExtension,
  type BaseKeymapExtension,
  type Extension,
  type HistoryExtension,
  type Union,
} from 'prosekit/core'
import { type DocExtension } from 'prosekit/extensions/doc'
import { defineGapCursor, type GapCursorExtension } from 'prosekit/extensions/gap-cursor'
import { defineHeading, type HeadingExtension } from 'prosekit/extensions/heading'
import { defineImageCommands, type ImageExtension } from 'prosekit/extensions/image'
import {
  defineParagraphCommands,
  defineParagraphKeymap,
  type ParagraphExtension,
} from 'prosekit/extensions/paragraph'
import { defineTable, type TableExtension } from 'prosekit/extensions/table'
import { defineText, type TextExtension } from 'prosekit/extensions/text'

import {
  divNodeSpec,
  spanMarkSpec,
  tableCaptionSpec,
  withDivParagraph,
  type DivContentOptions,
  type GlobalAttrs,
} from '../prosemirror/html-schema/index.js'
import {
  defineMarkGlobalAttrs,
  defineNodeGlobalAttrs,
  defineUniqueIds,
  type MarkGlobalAttrsExtension,
  type NodeGlobalAttrsExtension,
} from './global-attrs.js'
import { defineGapCursorParagraph } from './gap-cursor-paragraph.js'
import { defineList, type ListExtension, type ListOptions } from './list.js'
import { definePhrasingMarks, type PhrasingMarksExtension } from './phrasing-marks.js'
import { defineEm, defineStrong, type EmExtension, type StrongExtension } from './strong-em.js'
import { defineTableBorders } from './table-borders.js'
import { defineTableClasses } from './table-classes.js'
import { defineTableDeletion } from './table-deletion.js'

import type {
  GLOBAL_ATTR_MARKS,
  GLOBAL_ATTR_NODES} from '../prosemirror/html-schema/index.js';

/**
 * The base every ProseKit-based QTI editor in this repo builds on.
 *
 * ## Why this is not `prosekit/basic`
 *
 * ProseKit's own `defineBasicExtension()` is unusable for QTI, on two counts:
 *
 * 1. **Lists.** It ships a single flat `list` node that serialises to
 *    `<div class="prosemirror-flat-list" data-list-kind="bullet">` wrapping a
 *    `<div class="list-marker">` and a `<div class="list-content">`. QTI content is
 *    `ul` / `ol` / `li`, and `@qti-components/theme` styles those tags. Divs neither
 *    pick up that styling nor round-trip to QTI XML.
 * 2. **Mark names.** Its marks are named `bold` and `italic`. They do serialise to
 *    `<strong>` and `<em>`, so nothing renders wrong — but anything reading
 *    `schema.marks.strong` finds nothing, and the schema stops describing itself in
 *    QTI's vocabulary.
 *
 * `defineList` and `defineEm` / `defineStrong` in this package replace both: real
 * nested `ul` / `ol` / `li` reusing `prosemirror-schema-list`'s own parse and
 * serialise rules, and marks named for the tags they emit.
 *
 * ## The `richtext` group
 *
 * `qtiRubricBlock` has `content: 'richtext+'` — prose without interactions. The
 * prose nodes join that group here, once, so no host has to patch it in. That
 * patching is in fact impossible for paragraph: ProseKit's `defineParagraph()`
 * wraps its spec in `withPriority(spec, 4)` — the highest — so a later
 * `defineNodeSpec({ name: 'paragraph', group: 'block richtext' })` silently
 * loses the merge to paragraph's own `group: 'block'`, and rubric blocks end up
 * accepting everything but paragraphs. `defineQtiParagraph` below sidesteps it
 * by composing the paragraph node from ProseKit's exported parts and supplying
 * the spec itself, so the priority-4 spec is never in the union to begin with.
 *
 * ## Scope
 *
 * Only what every consumer needs. Editor-specific additions — text alignment, hard
 * breaks, selection decorations — are layered on by the consumer with `union()`.
 * Adding one here would silently change every editor's schema, and a node added to
 * the schema is a node that can appear in exported QTI.
 */
/**
 * ProseKit's doc node, rebuilt so an empty document fills with a paragraph.
 *
 * `defineDoc()` says `content: 'block+'`. ProseMirror answers "what goes in an empty doc?" with
 * `ContentMatch.defaultType` — the first edge of the content expression that is not text and has no
 * required attrs — and for a bare group reference that is whichever node happens to sit first in the
 * group. Here that is `qtiRubricBlock`, so selecting all and deleting left the author staring at an
 * empty feedback box rather than a blank line.
 *
 * Naming paragraph as the first alternative makes it the filler. The accepted node set does not
 * change: paragraph is already in `block`, so `(paragraph | block)+` admits and rejects exactly what
 * `block+` did.
 *
 * Rebuilt rather than patched with a second `defineNodeSpec({ name: 'doc', … })`. Measured: that
 * patch does not win the merge against `defineDoc()`'s own spec, and `content` stays `block+` —
 * the same trap documented above for paragraph's group. Supplying the spec ourselves means there is
 * nothing to lose the merge to.
 */
function defineQtiDoc(): DocExtension {
  return defineNodeSpec({
    name: 'doc',
    content: '(paragraph | block)+',
    topNode: true,
  }) as unknown as DocExtension
}

/**
 * The image node, shaped like ProseMirror's rather than ProseKit's.
 *
 * Same reasoning as `defineList`: where ProseKit's variant does not match the format we serialise
 * to, take the ProseMirror standard and extend it. ProseKit's image diverges from
 * `prosemirror-schema-basic` on all three points that matter here, and each one was a bug:
 *
 * | | prosemirror-schema-basic | ProseKit |
 * |---|---|---|
 * | level   | `inline`                  | `block`                              |
 * | attrs   | `src`, `alt`, `title`     | `src`, `width`, `height` — no `alt`  |
 * | parsing | reads the attributes      | measures `getBoundingClientRect()`   |
 *
 * 1. **Inline.** QTI's XSD does not allow `img` as a child of `qti-item-body`; it is phrasing
 *    content and needs a block parent. A block image can therefore only ever serialise to something
 *    the schema rejects, and it also cannot sit in a sentence — an icon or a maths glyph mid-text is
 *    ordinary assessment content. Inline makes `<p><img/></p>` parse and re-serialise unchanged.
 * 2. **`alt`.** ProseKit has no such attribute, so alternative text was destroyed on every
 *    import/export cycle — silently, and on assessment content, where it is an accessibility
 *    requirement rather than a nicety.
 * 3. **Attributes, not layout.** ProseKit derives width/height from `getBoundingClientRect()` and
 *    `naturalWidth`. During an import the DOM is detached, so both are 0 and the authored size is
 *    lost. Reading the attributes is also the only way to keep a percentage.
 *
 * `width` and `height` are `string`, not ProseKit's `number`. The sample items use `width="100%"`
 * as well as `width="250"`, and a numeric attr silently drops the percentage.
 *
 * Rebuilt rather than patched, like `defineQtiDoc` and `defineQtiParagraph` — see the note on
 * `defineQtiDoc` for why a second `defineNodeSpec` cannot be relied on to win the merge.
 * `defineImageCommands()` is ProseKit's and is reused unchanged.
 */
function defineQtiImage(): ImageExtension {
  return union(
    defineNodeSpec({
      name: 'image',
      inline: true,
      group: 'inline',
      draggable: true,
      attrs: {
        src: { default: null, validate: 'string|null' },
        alt: { default: null, validate: 'string|null' },
        title: { default: null, validate: 'string|null' },
        width: { default: null, validate: 'string|null' },
        height: { default: null, validate: 'string|null' },
      },
      parseDOM: [
        {
          tag: 'img[src]',
          getAttrs: (element: HTMLElement | string) => {
            if (typeof element === 'string') return { src: null }
            return {
              src: element.getAttribute('src') || null,
              // Not `|| null`: `alt=""` marks the image as decorative and QTI requires `alt` on `img`.
              alt: element.getAttribute('alt'),
              title: element.getAttribute('title') || null,
              width: element.getAttribute('width') || null,
              height: element.getAttribute('height') || null,
            }
          },
        },
      ],
      // prosemirror-model skips null values, so absent attributes stay absent on the way out. Only
      // the image's own attributes: the global ones (`xmlLang` is not a DOM name) are written by
      // `defineNodeGlobalAttrs`.
      toDOM: node => {
        const { src, alt, title, width, height } = node.attrs
        return ['img', { src, alt, title, width, height }]
      },
    }),
    defineImageCommands(),
  ) as unknown as ImageExtension
}

/**
 * ProseKit's paragraph node, rebuilt so its spec is ours to set.
 *
 * Identical to `defineParagraph()` apart from the `richtext` group membership,
 * the absence of the priority-4 wrapper — see the note above on why that
 * wrapper makes the group unpatchable from outside — and the `tag` attr.
 *
 * `tag` is `'div'` for a `<div>` that holds only inline content: it is a
 * paragraph, and it is written back as the div it was, so
 * `<div class="kader">text</div>` round-trips unchanged instead of becoming a
 * `<p>`. See `withDivParagraph` in `html-schema/div.ts`.
 */
function defineQtiParagraph(divContent: DivContentOptions): ParagraphExtension {
  return union(
    defineNodeSpec({
      name: 'paragraph',
      ...withDivParagraph(
        {
          content: 'inline*',
          group: 'block richtext',
          parseDOM: [{ tag: 'p' }],
          toDOM: () => ['p', 0],
        },
        divContent,
      ),
    }),
    defineParagraphCommands(),
    defineParagraphKeymap(),
  ) as unknown as ParagraphExtension
}

/** ProseKit's names for the prosemirror-tables nodes in `GLOBAL_ATTR_NODES`. */
const PROSEKIT_NODE_NAMES = {
  table_row: 'tableRow',
  table_cell: 'tableCell',
  table_header: 'tableHeaderCell',
} as const

type ProseKitNodeName<Name extends string> = Name extends keyof typeof PROSEKIT_NODE_NAMES
  ? (typeof PROSEKIT_NODE_NAMES)[Name]
  : Name

/**
 * The nodes of `GLOBAL_ATTR_NODES` that this extension has. The rest (`blockquote`,
 * `horizontal_rule`, `code_block`, `hard_break`) have no node here; a host that adds one adds
 * `defineNodeGlobalAttrs` for it.
 */
const GLOBAL_ATTR_NODE_TYPES = [
  'paragraph',
  'heading',
  'bullet_list',
  'ordered_list',
  'list_item',
  'image',
  'table',
  'tableRow',
  'tableCell',
  'tableHeaderCell',
] as const satisfies ReadonlyArray<ProseKitNodeName<(typeof GLOBAL_ATTR_NODES)[number]>>

/** The marks of `GLOBAL_ATTR_MARKS` that this extension has: all but `link`. */
const GLOBAL_ATTR_MARK_TYPES = ['em', 'strong', 'code'] as const satisfies ReadonlyArray<
  (typeof GLOBAL_ATTR_MARKS)[number]
>

export type SpanExtension = Extension<{ Marks: { span: GlobalAttrs } }>

export type DivExtension = Extension<{ Nodes: { div: GlobalAttrs } }>

export type BasicExtension = Union<
  [
    // Nodes
    DocExtension,
    TextExtension,
    ParagraphExtension,
    HeadingExtension,
    ListExtension,
    ImageExtension,
    TableExtension,
    DivExtension,
    // Marks
    PhrasingMarksExtension,
    EmExtension,
    StrongExtension,
    SpanExtension,
    // Global attributes
    NodeGlobalAttrsExtension<(typeof GLOBAL_ATTR_NODE_TYPES)[number]>,
    MarkGlobalAttrsExtension<(typeof GLOBAL_ATTR_MARK_TYPES)[number]>,
    // Behaviour
    BaseKeymapExtension,
    BaseCommandsExtension,
    HistoryExtension,
    GapCursorExtension,
  ]
>

export interface BasicExtensionOptions {
  /** Passed through to {@link defineList}. Off by default, matching `defineList`. */
  list?: ListOptions
  /**
   * Custom elements (tag names) that sit inside a line of text, so a `<div>` holding one is still a
   * paragraph written as a div. Every other custom element makes a div a container of blocks. A QTI
   * editor passes prose-qti's `QTI_INLINE_ELEMENTS`; `defineQtiExtension()` does that already.
   */
  inlineElements?: readonly string[]
}

export function defineBasicExtension(options?: BasicExtensionOptions): BasicExtension {
  return union(
    // Nodes
    defineQtiDoc(),
    defineNodeAttr({ type: 'doc', attr: 'title', default: '' }),
    defineNodeAttr({ type: 'doc', attr: 'identifier', default: '' }),
    defineText(),
    defineQtiParagraph({ inlineElements: options?.inlineElements }),
    defineHeading(),
    defineList(options?.list),
    defineQtiImage(),
    defineTable(),
    // Table's own spec has no priority override, so a plain patch reaches it.
    defineNodeSpec({ name: 'table', group: 'block richtext' }),
    // ProseKit's cell content is 'block+'. `createAndFill()` picks whichever `block`-group node
    // sorts first to fill a new empty cell, and since interaction nodes are also `group: 'block'`,
    // that was not paragraph — every inserted table came out pre-filled with a question. Naming
    // paragraph as the first alternative makes it the filler without narrowing what a cell accepts:
    // interactions stay legal content, same reasoning as `defineQtiDoc` above.
    defineNodeSpec({ name: 'tableCell', content: '(paragraph | block)+' }),
    defineNodeSpec({ name: 'tableHeaderCell', content: '(paragraph | block)+' }),
    // A class on a table, row or cell survives load → save (`qti-bordered` is how an author asks for
    // lines); a bordered table's new rows and columns get its lines too.
    defineTableClasses(),
    defineTableBorders(),
    // `<caption>`, kept as a table attribute — see `table-caption.ts` for why it cannot be a node.
    // After `defineTableClasses()`: both set the table's `toDOM`, the last one wins, and only this
    // one writes the caption back (both write an explicit attrs object, so the class still lands).
    defineNodeSpec({ name: 'table', ...tableCaptionSpec }),
    // A div of blocks with a class, id or language that no other rule owns; see `div.ts`. Lowest
    // parse priority, so `qtiLayoutDiv` and every other div rule still wins.
    defineNodeSpec<'div', GlobalAttrs>({ name: 'div', ...divNodeSpec }),
    // Marks
    // Before em/strong: ProseKit ranks a later registration higher. See phrasing-marks.ts.
    definePhrasingMarks(),
    defineEm(),
    defineStrong(),
    // After em/strong, so it ranks before them: a span is written outside them. See `span.ts`.
    defineMarkSpec<'span', GlobalAttrs>({ name: 'span', ...spanMarkSpec }),
    // `class`, `id`, `lang`, `xml:lang` and `title` on the nodes and marks above whose spec is not ours to
    // set; the phrasing marks and the span carry them in their specs. See `global-attrs.ts`.
    ...GLOBAL_ATTR_NODE_TYPES.map(type => defineNodeGlobalAttrs(type)),
    ...GLOBAL_ATTR_MARK_TYPES.map(type => defineMarkGlobalAttrs(type)),
    // …and a split or a paste must not leave two nodes with the same id.
    defineUniqueIds(),
    // Behaviour
    defineBaseKeymap(),
    defineBaseCommands(),
    defineHistory(),
    defineGapCursor(),
    // The gap cursor decides where you can type; this decides what typing there produces. See the
    // module note — the default picks whichever textblock sorts first, which is not `paragraph`.
    defineGapCursorParagraph(),
    // Backspace / Delete on a fully selected table removes it; prosemirror-tables only empties it.
    defineTableDeletion(),
  ) as BasicExtension
}
