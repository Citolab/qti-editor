/**
 * Minimal ProseMirror editor app — composition root.
 *
 * This module is deliberately ProseMirror-only: it builds the editor (state,
 * view, history, keymaps, menu bar, gap/drop cursors) and wires it into the
 * page layout from `index.html` (item `<select>`, editor pane, attributes
 * `<aside>`). The only non-core plugins it pulls in are the generic
 * attributes-panel and block-select plugins from `@qti-editor/prosemirror-plugins`.
 *
 * QTI-specific concerns are split across two siblings: `prosemirror-qti.ts`
 * owns the descriptor registry, plugins, attribute allowlist, and the QTI 3.0
 * import/export roundtrip; `schema.ts` owns the document topology (basic prose
 * nodes + lists/tables + interaction NodeSpecs, with per-name overrides). Both
 * are consumed here through narrow imports.
 */

import { renderSchemaGapNotice } from './components/schema-gap-notice.js';
import { loadQtiItems, importQtiItem, exportQtiItem } from './prosemirror-qti.js';
import { appSchema as schema } from './schema.js';
import { mountEditor } from './editor.js';

import type { EditorView } from 'prosemirror-view';

const itemList = document.querySelector<HTMLSelectElement>('#item-list')!;
const editorHost = document.querySelector<HTMLElement>('#editor-host')!;
const exportBtn = document.querySelector<HTMLButtonElement>('#export-btn')!;
const openBtn = document.querySelector<HTMLButtonElement>('#open-btn')!;
const attributesPanel = document.querySelector<HTMLElement>('#attributes-panel')!;
const schemaGapNotice = document.querySelector<HTMLElement>('#schema-gap-notice')!;

let view: EditorView | null = null;

exportBtn.addEventListener('click', () => {
  if (!view) return;
  const xml = exportQtiItem(view.state.doc, schema);
  const url = URL.createObjectURL(new Blob([xml], { type: 'application/xml' }));
  const link = Object.assign(document.createElement('a'), { href: url, download: 'item.xml' });
  link.click();
  URL.revokeObjectURL(url);
});

/**
 * Encode the current item as base64 and open it in qti.citolab.nl's preview
 * with `?sharedQti=...`. Mirrors the share-link format the preview app
 * already accepts. Uses TextEncoder→btoa so non-ASCII characters in the
 * item (Dutch accents, em-dashes) survive the round-trip.
 */
openBtn.addEventListener('click', () => {
  if (!view) return;
  const xml = exportQtiItem(view.state.doc, schema);
  const bytes = new TextEncoder().encode(xml);
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  const base64 = btoa(binary);
  const url = `https://qti.citolab.nl/preview?sharedQti=${encodeURIComponent(base64)}`;
  window.open(url, '_blank', 'noopener');
});

const items = await loadQtiItems();

itemList.innerHTML = items.map(item => `<option value="${item.href}">${item.category || item.identifier}</option>`).join('');

itemList.addEventListener('change', () => {
  if (itemList.value) void openItem(itemList.value);
});

async function openItem(href: string): Promise<void> {
  attributesPanel.innerHTML = '';

  const imported = await importQtiItem(href, schema);

  // Say what the schema could not represent before the document is on screen, so the notice is read
  // as part of opening the item rather than as a later complaint about it.
  renderSchemaGapNotice(schemaGapNotice, imported.gaps);

  view?.destroy();
  editorHost.innerHTML = '';
  view = mountEditor(editorHost, imported.doc, attributesPanel);
  exportBtn.disabled = false;
  openBtn.disabled = false;
}
