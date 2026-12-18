import { parseQtiInteger, qtiAttributes } from '../../qti-attributes.js';

import type { DOMOutputSpec, NodeSpec } from 'prosemirror-model';

const keptAttributes = qtiAttributes({ matchGroup: 'match-group' });

/*
 * No `group: 'block'`: a gap-match chip is only ever legal inside a `qti-gap-match-interaction`,
 * and `qtiGapMatchInteraction` names it directly (`qtiPrompt? qtiGapText+ paragraph+`). Loose at
 * item-body level it is not valid QTI, and while it was in the group it was also what ProseMirror
 * auto-inserted there. See "The block group" in schema/create-qti-schema.ts.
 */
export const qtiGapTextNodeSpec: NodeSpec = {
  // A formula can be what is dragged: 1EdTech's gap-match-example-2.xml has four. With `text*` the
  // parser lifted each `<math>` out, closing the interaction around it and leaving the chips empty.
  content: '(text | mathml)*',
  placeholder: 'Enter gap text…',
  attrs: {
    identifier: { default: null },
    matchMax: { default: 1 },
    // As on `qti-simple-associable-choice`: 0, the XSD default, is not written.
    matchMin: { default: 0 },
    ...keptAttributes.attrs,
  },
  parseDOM: [
    {
      tag: 'qti-gap-text',
      getAttrs: (node: Node | string) => {
        if (!(node instanceof HTMLElement)) return {};
        const matchMax = node.getAttribute('match-max');
        return {
          identifier: node.getAttribute('identifier'),
          matchMax: matchMax ? parseInt(matchMax, 10) : 1,
          matchMin: parseQtiInteger(node.getAttribute('match-min')) ?? 0,
          ...keptAttributes.parse(node),
        };
      },
    },
  ],
  toDOM(node): DOMOutputSpec {
    const attrs: Record<string, string> = {};
    if (node.attrs.identifier) attrs.identifier = node.attrs.identifier;
    Object.assign(attrs, keptAttributes.domAttrs(node.attrs));
    if (node.attrs.matchMin > 0) attrs['match-min'] = String(node.attrs.matchMin);
    // `match-max` is required on qti-gap-text (QTI 3.0 XSD), so it is written even at its default of 1.
    attrs['match-max'] = String(node.attrs.matchMax);
    return ['qti-gap-text', attrs, 0];
  },
};
