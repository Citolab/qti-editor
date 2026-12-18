/**
 * Infinite-canvas page — composition root.
 *
 * `<qti-canvas>` knows nothing about QTI or ProseMirror; this module supplies the item catalog and the
 * `mountItem` callback that turns an item frame into a live editor (the same `mountEditor` the single-item
 * page uses). The scene is kept in localStorage, including each item's current document.
 */

import { Node as ProseMirrorNode } from 'prosemirror-model';

import { mountEditor } from '../editor.js';
import { exportQtiItem, importQtiItem, loadQtiItems } from '../prosemirror-qti.js';
import { appSchema as schema } from '../schema.js';
import './qti-canvas/index.js';
import { emptyScene, newId, type Scene } from './scene.js';

import type { QtiCanvas, MountItem } from './qti-canvas/index.js';

const STORAGE_KEY = 'qti-canvas-scene-v1';

const canvas = document.querySelector<QtiCanvas>('#canvas')!;
const attributesPanel = document.querySelector<HTMLElement>('#canvas-attributes')!;

const mountItem: MountItem = async (frame, host, onChange) => {
  // Restore the saved document if there is one; otherwise import the source item.
  const doc = frame.doc ? ProseMirrorNode.fromJSON(schema, frame.doc) : (await importQtiItem(frame.href, schema)).doc;
  const view = mountEditor(host, doc, attributesPanel);

  // `mountEditor` owns dispatchTransaction, so wrap it to report edits to the canvas.
  view.setProps({
    dispatchTransaction(tr) {
      view.updateState(view.state.apply(tr));
      if (tr.docChanged) onChange();
    }
  });

  return {
    destroy: () => view.destroy(),
    snapshot: () => view.state.doc.toJSON(),
    exportXml: () => exportQtiItem(view.state.doc, schema)
  };
};

function loadScene(): Scene | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Scene) : null;
  } catch {
    return null;
  }
}

canvas.mountItem = mountItem;
canvas.addEventListener('scene-change', event => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify((event as CustomEvent<Scene>).detail));
  } catch {
    /* storage full or unavailable — the board still works, it just won't persist */
  }
});

const items = await loadQtiItems();
canvas.catalog = items.map(item => ({ href: item.href, label: item.category || item.identifier }));

const saved = loadScene();
if (saved) {
  canvas.scene = saved;
} else {
  // First visit: a small starter board so the canvas isn't empty.
  const [first, second] = items;
  const scene = emptyScene();
  scene.viewport = { x: 40, y: 40, zoom: 0.8 };
  if (first) scene.frames.push({ id: newId(), kind: 'item', href: first.href, title: first.category || first.identifier, x: 0, y: 0, w: 720 });
  if (second) scene.frames.push({ id: newId(), kind: 'item', href: second.href, title: second.category || second.identifier, x: 800, y: 0, w: 720 });
  scene.frames.push({ id: newId(), kind: 'note', x: 0, y: -200, w: 240, h: 150, text: 'Drag items by their title bar.\nPan: scroll or Space-drag. Zoom: Ctrl/⌘+scroll.', color: '#fff3a3' });
  canvas.scene = scene;
}

// Show the attributes drawer only while an item editor has focus; it describes that editor's selection.
attributesPanel.hidden = true;
canvas.addEventListener('focusin', event => {
  attributesPanel.hidden = !(event.target as HTMLElement).closest('.frame.item');
});
canvas.addEventListener('pointerdown', event => {
  if (!(event.target as HTMLElement).closest('.frame.item')) attributesPanel.hidden = true;
});

// Frame the starter board once its editors have laid out.
if (!saved) {
  await canvas.updateComplete;
  setTimeout(() => canvas.zoomToFit(), 600);
}
