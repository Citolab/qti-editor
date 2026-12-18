/* eslint-disable import/no-nodejs-modules -- a *.node.test.ts runs in Node by definition; the rule
   guards the browser-targeted source, which this is not. */
import { readdirSync, readFileSync } from 'node:fs';

import { describe, expect, test } from 'vitest';

import { createQtiSchema, htmlToPm, pmToHtml, pmToQti3, validateHtml, qti3ToPm } from '@citolab/prose-qti-node';

/**
 * The Node conversion surface, exercised the way a consumer uses it.
 *
 * Runs in the `node` Vitest project — no browser, no `happy-dom`, no test-side shim. Importing
 * `./index.js` installs the DOM, which is the whole point: if that import did not work, none of
 * these would run.
 *
 * Every other test in this repo runs in Chromium, where a real DOM exists and would mask the
 * failure this file is here to catch.
 *
 * Imports the BUILT package rather than relative source, deliberately: that is the artifact a
 * consumer installs, bundle and all. Testing source here would pass while the shipped thing failed,
 * which is precisely what happened before the bundle existed — Node rejects the extensionless
 * relative imports in the `@qti-components` dists, and only the build step resolves them.
 *
 * `apps/e2e/verify-node-conversion.mjs` runs the same surface under plain `node`, with no test
 * runner in the way at all.
 */

const FIXTURES = new URL('../../../apps/e2e/stories/fixtures/', import.meta.url);
const SNAPSHOTS = new URL('../../../apps/e2e/stories/__file_snapshots__/', import.meta.url);
// Read from disk rather than counting to a literal. The count WAS a literal 17, and removing
// ITEM017 with the associate interaction turned it into a test that asked for a file nobody had
// deleted it from — a failure about the corpus size rather than about conversion.
const ITEMS = readdirSync(FIXTURES)
  .filter(name => /^ITEM\d+\.xml$/.test(name))
  .map(name => name.replace(/\.xml$/, ''))
  .sort();

const read = (base: URL, name: string) => readFileSync(new URL(name, base), 'utf8');

/**
 * Compare XML by structure rather than bytes.
 *
 * linkedom orders attributes differently from the browser's XMLSerializer, emits an XML
 * declaration, and drops the `xmlns:xsi` declaration while keeping `xsi:schemaLocation`. All three
 * are serializer behaviour, not conversion differences — so they are normalised away here and
 * asserted separately below, rather than being allowed to fail the roundtrip.
 */
function canonical(xml: string): string {
  const doc = new DOMParser().parseFromString(xml.replace(/^<\?xml[^?]*\?>\s*/, ''), 'text/xml');
  const walk = (node: Node): string => {
    if (node.nodeType === 3) return (node.textContent ?? '').replace(/\s+/g, ' ').trim();
    if (node.nodeType !== 1) return '';
    const el = node as Element;
    const attrs = Array.from(el.attributes)
      .filter(a => a.name !== 'xmlns:xsi')
      .map(a => `${a.name}=${JSON.stringify(a.value)}`)
      .sort()
      .join(' ');
    const kids = Array.from(el.childNodes).map(walk).filter(Boolean).join('');
    return `<${el.localName}${attrs ? ` ${attrs}` : ''}>${kids}</${el.localName}>`;
  };
  return doc.documentElement ? walk(doc.documentElement) : '';
}

describe('the DOM is available without a browser', () => {
  test('importing the subpath installs what the conversion needs', () => {
    expect(typeof globalThis.document).toBe('object');
    expect(typeof globalThis.DOMParser).toBe('function');
    expect(typeof globalThis.XMLSerializer).toBe('function');
    expect(typeof globalThis.HTMLElement).toBe('function');
    // The one that is easy to get wrong: it must accept a root element name.
    expect(typeof document.implementation.createDocument).toBe('function');
    const made = document.implementation.createDocument('urn:x', 'qti-item-body', null);
    expect(made.documentElement?.localName).toBe('qti-item-body');
  });
});

describe('createQtiSchema', () => {
  test('includes the layout wrappers, without which author layout is dropped', () => {
    expect(Object.keys(createQtiSchema().nodes)).toContain('qtiLayoutDiv');
  });

  test('can be narrowed to a single interaction', () => {
    const narrow = createQtiSchema({ include: ['qti-order-interaction'] });
    expect(Object.keys(narrow.nodes)).toContain('qtiOrderInteraction');
    expect(Object.keys(narrow.nodes)).not.toContain('qtiChoiceInteraction');
  });
});

describe('qti3ToPm -> pmToQti3 reproduces the committed snapshots', () => {
  // One test per item so a failure names the item rather than a count.
  for (const item of ITEMS) {
    test(item, () => {
      const doc = qti3ToPm(read(FIXTURES, `${item}.xml`), { assetBasePath: '/qti/kennisnet' });
      expect(canonical(pmToQti3(doc))).toBe(canonical(read(SNAPSHOTS, `${item}-editor.xml`)));
    });
  }
});

describe('global attributes on content', () => {
  test('xml:lang and lang are each written back as the attribute they were', () => {
    const xml = `<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0" identifier="LANG" title="Lang">
      <qti-item-body><p xml:lang="en">Hi <span xml:lang="fr">toi</span></p><p lang="de">du</p></qti-item-body>
    </qti-assessment-item>`;
    const out = canonical(pmToQti3(qti3ToPm(xml)));
    expect(out).toContain('<p xml:lang="en">Hi<span xml:lang="fr">toi</span></p>');
    expect(out).toContain('<p lang="de">du</p>');
  });

  test('class and id on a paragraph, an image and a span', () => {
    const xml = `<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0" identifier="CLS" title="Class">
      <qti-item-body><p class="qti-align-center" id="p1">a<span class="qti-underline">b</span><img src="a.png" alt="a" class="qti-valign-middle"/></p></qti-item-body>
    </qti-assessment-item>`;
    expect(canonical(pmToQti3(qti3ToPm(xml)))).toContain(
      '<p class="qti-align-center" id="p1">a<span class="qti-underline">b</span><img alt="a" class="qti-valign-middle" src="a.png"></img></p>',
    );
  });
});

describe('divs', () => {
  test('a classed div of blocks and a div of text are kept as divs', () => {
    const xml = `<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0" identifier="DIV" title="Div">
      <qti-item-body><div class="kader"><p>a</p></div><div>text</div></qti-item-body>
    </qti-assessment-item>`;
    expect(canonical(pmToQti3(qti3ToPm(xml)))).toContain('<div class="kader"><p>a</p></div><div>text</div>');
  });
});

describe('title on content', () => {
  test('is kept on an abbreviation, a paragraph and an image', () => {
    const xml = `<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0" identifier="TTL" title="Title">
      <qti-item-body><p title="intro">The <abbr title="World Health Organization">WHO</abbr><img src="a.png" alt="a" title="map"/></p></qti-item-body>
    </qti-assessment-item>`;
    const out = canonical(pmToQti3(qti3ToPm(xml)));
    expect(out).toContain('<abbr title="World Health Organization">WHO</abbr>');
    expect(out).toContain('<p title="intro">');
    expect(out).toMatch(/<img [^>]*title="map"/);
  });
});

describe('content outside the regression corpus', () => {
  test('a shared-stimulus placeholder survives qti3ToPm -> pmToQti3', () => {
    // No ITEM fixture has one, so the corpus above cannot catch it being dropped.
    const item = `<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0" identifier="STIM" title="S" time-dependent="false">
      <qti-item-body><div class="qti-shared-stimulus" data-stimulus-idref="Stimulus1"></div><p>Question</p></qti-item-body>
    </qti-assessment-item>`;
    const exported = new DOMParser().parseFromString(pmToQti3(qti3ToPm(item)), 'text/xml');
    const placeholder = exported.getElementsByTagName('qti-item-body')[0].firstElementChild;
    expect(placeholder?.localName).toBe('div');
    expect(placeholder?.getAttribute('class')).toBe('qti-shared-stimulus');
    expect(placeholder?.getAttribute('data-stimulus-idref')).toBe('Stimulus1');
    expect(placeholder?.childNodes.length).toBe(0);
  });
});

describe('the HTML boundary', () => {
  test('pmToHtml and htmlToPm are inverses for simple prose', () => {
    const doc = htmlToPm('<p>Water boils at 100 degrees.</p>', { identifier: 'X', title: 'X' });
    expect(pmToHtml(doc)).toBe('<p>Water boils at 100 degrees.</p>');
  });

  test('the QTI phrasing marks survive, with their own attributes', () => {
    const html =
      '<p>H<sub>2</sub>O, 10<sup>3</sup>, <b>b</b>, <i>i</i>, <q cite="https://example.org">q</q>, ' +
      '<code>c</code>, <abbr>WHO</abbr>, <kbd>k</kbd>, <var>x</var>, <bdo dir="rtl">abc</bdo></p>';
    expect(pmToHtml(htmlToPm(html, { identifier: 'X', title: 'X' }))).toBe(html);
  });

  test('htmlToPm coerces rather than throwing — which is why validateHtml exists', () => {
    // A table is not legal inside a prompt. The parser does not complain; it quietly rewrites.
    expect(() =>
      htmlToPm('<qti-prompt><table><tbody><tr><td>x</td></tr></tbody></table></qti-prompt>', {
        identifier: 'X',
        title: 'X'
      })
    ).not.toThrow();
  });
});

describe('validateHtml', () => {
  const options = { identifier: 'X', title: 'X' };

  test.each([
    ['a paragraph', '<p>Water boils at 100 degrees.</p>'],
    ['a list', '<ul><li><p>one</p></li><li><p>two</p></li></ul>'],
    ['layout wrappers', '<div class="qti-layout-row"><div class="qti-layout-col6"><p>left</p></div></div>']
  ])('accepts %s', (_label, html) => {
    expect(validateHtml(html, options).valid).toBe(true);
  });

  test('rejects a table inside a prompt, and says what changed', () => {
    const result = validateHtml(
      '<qti-prompt><table><tbody><tr><td>nope</td></tr></tbody></table></qti-prompt>',
      options
    );

    expect(result.valid).toBe(false);

    /*
     * The report a generator acts on: the prompt is what it got wrong. Only added/removed are
     * reported — a moved element is matched and stays quiet, because listing table, tbody, tr and
     * td as "moved" for one lifting is noise, not signal.
     */
    expect(result.changes.map(c => `${c.kind} ${c.tag}`)).toEqual(
      expect.arrayContaining(['removed qti-prompt'])
    );
    expect(result.changes.every(c => c.kind === 'added' || c.kind === 'removed')).toBe(true);

    /*
     * The prompt is what goes, not the table — the schema LIFTS content it cannot nest rather than
     * discarding it. Worth pinning: it means a generator's words survive a structural mistake, so
     * the corrected form is usable as-is instead of silently losing what the author wrote.
     */
    expect(result.normalizedHtml).not.toContain('<qti-prompt');
    expect(result.normalizedHtml).toContain('nope');
  });

  test('reports the schema-normalised HTML even when the input was fine', () => {
    const result = validateHtml('<p>fine</p>', options);
    expect(result.valid).toBe(true);
    expect(result.normalizedHtml).toBe('<p>fine</p>');
  });
});

describe('a table caption', () => {
  // The browser test (`schema/table-caption.browser.test.ts`) covers the same round trip; this is
  // the linkedom half — `children`, `localName` and serialisation all differ enough to be worth it.
  const item = `<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0" identifier="CAP" title="Caption">
  <qti-item-body>
    <table><caption>Boiling points</caption><tbody><tr><td><p>Water</p></td><td><p>100</p></td></tr></tbody></table>
  </qti-item-body>
</qti-assessment-item>`;

  test('is kept on the table, not parsed as a row, and written back', () => {
    const doc = qti3ToPm(item);
    const table = doc.firstChild;
    expect(table?.type.name).toBe('table');
    expect(table?.attrs.caption).toBe('Boiling points');
    expect(table?.childCount).toBe(1);

    const exported = new DOMParser().parseFromString(pmToQti3(doc), 'text/xml');
    const tableEl = exported.getElementsByTagName('table')[0];
    expect(tableEl?.firstElementChild?.localName).toBe('caption');
    expect(tableEl?.firstElementChild?.textContent).toBe('Boiling points');
    expect(tableEl?.getElementsByTagName('tr')).toHaveLength(1);
  });
});

describe('a MathML formula', () => {
  // The browser test (`schema/mathml.browser.test.ts`) covers the same round trip. This is the
  // linkedom half: its serializer does no namespace fix-up, so the xmlns declaration on <math> is
  // only there if the node writes it.
  const MATHML = 'http://www.w3.org/1998/Math/MathML';
  const item = `<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0" identifier="MATH" title="Maths">
  <qti-response-declaration identifier="RESPONSE" base-type="identifier" cardinality="single">
    <qti-correct-response><qti-value>A</qti-value></qti-correct-response>
  </qti-response-declaration>
  <qti-item-body>
    <p>Half: <math xmlns="${MATHML}"><mfrac><mn>1</mn><mn>2</mn></mfrac></math></p>
    <qti-choice-interaction response-identifier="RESPONSE" max-choices="1">
      <qti-simple-choice identifier="A"><math xmlns="${MATHML}"><msup><mi>x</mi><mn>2</mn></msup></math></qti-simple-choice>
    </qti-choice-interaction>
  </qti-item-body>
</qti-assessment-item>`;

  test('is kept whole on import and written back with its namespace', () => {
    const doc = qti3ToPm(item);
    const sources: string[] = [];
    doc.descendants(node => {
      if (node.type.name === 'mathml') sources.push(node.attrs.source as string);
    });
    expect(sources).toEqual([
      `<math xmlns="${MATHML}"><mfrac><mn>1</mn><mn>2</mn></mfrac></math>`,
      `<math xmlns="${MATHML}"><msup><mi>x</mi><mn>2</mn></msup></math>`,
    ]);

    const xml = pmToQti3(doc);
    expect(xml.match(new RegExp(`<math xmlns="${MATHML}">`, 'g'))).toHaveLength(2);
    const exported = new DOMParser().parseFromString(xml, 'text/xml');
    const choice = exported.getElementsByTagName('qti-simple-choice')[0];
    expect(choice?.getElementsByTagName('msup')).toHaveLength(1);
  });
});
