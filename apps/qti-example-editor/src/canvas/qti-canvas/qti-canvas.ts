import { LitElement, html, nothing, svg } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { live } from 'lit/directives/live.js';
import { repeat } from 'lit/directives/repeat.js';

import {
  INK_COLORS,
  NOTE_COLORS,
  emptyScene,
  newId,
  strokePath,
  type Frame,
  type ItemFrame,
  type NoteFrame,
  type Scene,
  type Tool
} from '../scene.js';

/** What the host returns for a mounted item. The canvas knows nothing about the editor behind it. */
export interface ItemHandle {
  destroy(): void;
  /** Current document as JSON, stored on the frame so edits persist. */
  snapshot(): unknown;
  /** Standard QTI XML for the item, if the host can export it. */
  exportXml?(): string;
}

export type MountItem = (frame: ItemFrame, host: HTMLElement, onChange: () => void) => ItemHandle | Promise<ItemHandle>;

export interface CatalogEntry {
  href: string;
  label: string;
}

const MIN_ZOOM = 0.1;
const MAX_ZOOM = 4;
const MIN_W = 160;
const TOOLS: { tool: Tool; label: string; key: string; title: string }[] = [
  { tool: 'select', label: '↖', key: 'V', title: 'Select / move (V)' },
  { tool: 'hand', label: '✋', key: 'H', title: 'Pan (H, or hold Space)' },
  { tool: 'note', label: '🗒', key: 'N', title: 'Sticky note (N)' },
  { tool: 'draw', label: '✎', key: 'D', title: 'Draw (D)' },
  { tool: 'erase', label: '⌫', key: 'E', title: 'Erase strokes (E)' }
];

const isEditableTarget = (event: Event): boolean =>
  event.composedPath().some(node => {
    if (!(node instanceof HTMLElement)) return false;
    return node.isContentEditable || node.tagName === 'INPUT' || node.tagName === 'TEXTAREA' || node.tagName === 'SELECT';
  });

/**
 * An infinite canvas: a pan/zoomable world of DOM frames (live item editors and sticky notes) with an SVG
 * ink layer on top. Frames are real elements inside a CSS-transformed container, which is what lets a
 * ProseMirror editor live on the board — a `<canvas>`-rendered board could not host one.
 *
 * Light DOM on purpose: the QTI theme and editor CSS are document-level stylesheets.
 *
 * Gestures: wheel pans, Ctrl/⌘+wheel or pinch zooms at the cursor, Space/middle-drag or the hand tool pans.
 */
@customElement('qti-canvas')
export class QtiCanvas extends LitElement {
  @property({ attribute: false }) scene: Scene = emptyScene();
  @property({ attribute: false }) catalog: CatalogEntry[] = [];
  @property({ attribute: false }) mountItem?: MountItem;

  @state() private tool: Tool = 'select';
  @state() private selectedId: string | null = null;
  @state() private inkColor = INK_COLORS[0];
  @state() private spaceDown = false;

  private handles = new Map<string, ItemHandle>();
  private mounting = new Set<string>();
  private zCounter = 1;
  private commitTimer = 0;

  protected override createRenderRoot(): HTMLElement {
    return this;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    for (const handle of this.handles.values()) handle.destroy();
    this.handles.clear();
  }

  protected override firstUpdated(): void {
    // Non-passive: Ctrl+wheel must preventDefault or the browser zooms the page.
    this.viewportEl.addEventListener('wheel', this.onWheel, { passive: false });
    this.zCounter = Math.max(1, ...this.scene.frames.map(frame => frame.z ?? 0)) + 1;
  }

  protected override updated(): void {
    const live = new Set(this.scene.frames.map(frame => frame.id));
    for (const [id, handle] of this.handles) {
      if (!live.has(id)) {
        handle.destroy();
        this.handles.delete(id);
      }
    }
    for (const frame of this.scene.frames) {
      if (frame.kind !== 'item' || this.handles.has(frame.id) || this.mounting.has(frame.id)) continue;
      void this.mount(frame);
    }
  }

  private async mount(frame: ItemFrame): Promise<void> {
    const host = this.querySelector<HTMLElement>(`[data-id="${frame.id}"] .frame-body`);
    if (!host || !this.mountItem) return;
    this.mounting.add(frame.id);
    try {
      const handle = await this.mountItem(frame, host, () => this.scheduleCommit());
      // The frame may have been deleted while the item was loading.
      if (this.scene.frames.some(f => f.id === frame.id)) this.handles.set(frame.id, handle);
      else handle.destroy();
    } finally {
      this.mounting.delete(frame.id);
    }
  }

  // ---- public API ---------------------------------------------------------------------------------------

  addItem(entry: CatalogEntry, doc?: unknown): ItemFrame {
    const at = this.viewportCenter();
    const offset = (this.scene.frames.length % 6) * 24;
    const frame: ItemFrame = {
      id: newId(),
      kind: 'item',
      href: entry.href,
      title: entry.label,
      x: at.x - 360 + offset,
      y: at.y - 200 + offset,
      w: 720,
      z: this.zCounter++,
      doc
    };
    this.patchScene({ frames: [...this.scene.frames, frame] });
    this.selectedId = frame.id;
    return frame;
  }

  addNote(x: number, y: number): NoteFrame {
    const note: NoteFrame = {
      id: newId(),
      kind: 'note',
      x,
      y,
      w: 200,
      h: 160,
      text: '',
      color: NOTE_COLORS[this.scene.frames.filter(f => f.kind === 'note').length % NOTE_COLORS.length],
      z: this.zCounter++
    };
    this.patchScene({ frames: [...this.scene.frames, note] });
    this.selectedId = note.id;
    void this.updateComplete.then(() => this.querySelector<HTMLTextAreaElement>(`[data-id="${note.id}"] textarea`)?.focus());
    return note;
  }

  zoomToFit(): void {
    const rects = this.scene.frames.map(frame => {
      const el = this.querySelector<HTMLElement>(`[data-id="${frame.id}"]`);
      return { x: frame.x, y: frame.y, w: frame.w, h: el ? el.offsetHeight : 200 };
    });
    for (const stroke of this.scene.strokes) {
      const xs = stroke.points.map(p => p[0]);
      const ys = stroke.points.map(p => p[1]);
      rects.push({ x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) });
    }
    if (rects.length === 0) return this.setViewport({ x: 0, y: 0, zoom: 1 });
    const minX = Math.min(...rects.map(r => r.x));
    const minY = Math.min(...rects.map(r => r.y));
    const maxX = Math.max(...rects.map(r => r.x + r.w));
    const maxY = Math.max(...rects.map(r => r.y + r.h));
    const box = this.viewportEl.getBoundingClientRect();
    const pad = 80;
    const zoom = Math.min(1, Math.max(MIN_ZOOM, Math.min((box.width - pad * 2) / (maxX - minX), (box.height - pad * 2) / (maxY - minY))));
    this.setViewport({
      zoom,
      x: (box.width - (maxX - minX) * zoom) / 2 - minX * zoom,
      y: (box.height - (maxY - minY) * zoom) / 2 - minY * zoom
    });
  }

  // ---- state helpers ------------------------------------------------------------------------------------

  private get viewportEl(): HTMLElement {
    return this.querySelector<HTMLElement>('.viewport')!;
  }

  private patchScene(patch: Partial<Scene>): void {
    this.scene = { ...this.scene, ...patch };
    this.scheduleCommit();
  }

  private setViewport(viewport: Scene['viewport']): void {
    this.patchScene({ viewport });
  }

  private patchFrame(id: string, patch: Partial<Frame>): void {
    this.patchScene({ frames: this.scene.frames.map(frame => (frame.id === id ? ({ ...frame, ...patch } as Frame) : frame)) });
  }

  private scheduleCommit(): void {
    window.clearTimeout(this.commitTimer);
    this.commitTimer = window.setTimeout(() => this.commit(), 300);
  }

  /** Emit the scene, with item documents snapshotted from their live editors. */
  private commit(): void {
    const frames = this.scene.frames.map(frame =>
      frame.kind === 'item' && this.handles.has(frame.id) ? { ...frame, doc: this.handles.get(frame.id)!.snapshot() } : frame
    );
    this.dispatchEvent(new CustomEvent('scene-change', { detail: { ...this.scene, frames } satisfies Scene }));
  }

  private toWorld(clientX: number, clientY: number): { x: number; y: number } {
    const box = this.viewportEl.getBoundingClientRect();
    const { x, y, zoom } = this.scene.viewport;
    return { x: (clientX - box.left - x) / zoom, y: (clientY - box.top - y) / zoom };
  }

  private viewportCenter(): { x: number; y: number } {
    const box = this.viewportEl.getBoundingClientRect();
    return this.toWorld(box.left + box.width / 2, box.top + box.height / 2);
  }

  private zoomAt(clientX: number, clientY: number, factor: number): void {
    const { x, y, zoom } = this.scene.viewport;
    const box = this.viewportEl.getBoundingClientRect();
    const next = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom * factor));
    const k = next / zoom;
    const cx = clientX - box.left;
    const cy = clientY - box.top;
    this.setViewport({ zoom: next, x: cx - (cx - x) * k, y: cy - (cy - y) * k });
  }

  private raise(id: string): void {
    this.patchFrame(id, { z: this.zCounter++ });
  }

  // ---- gestures -----------------------------------------------------------------------------------------

  private onWheel = (event: WheelEvent): void => {
    event.preventDefault();
    if (event.ctrlKey || event.metaKey) {
      this.zoomAt(event.clientX, event.clientY, Math.exp(-event.deltaY * 0.01));
    } else {
      const { x, y, zoom } = this.scene.viewport;
      this.setViewport({ zoom, x: x - event.deltaX, y: y - event.deltaY });
    }
  };

  private onKeyDown = (event: KeyboardEvent): void => {
    if (isEditableTarget(event)) return;
    if (event.code === 'Space') {
      this.spaceDown = true;
      event.preventDefault();
      return;
    }
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    const hit = TOOLS.find(t => t.key.toLowerCase() === event.key.toLowerCase());
    if (hit) this.tool = hit.tool;
    else if (event.key === 'Escape') {
      this.tool = 'select';
      this.selectedId = null;
    } else if ((event.key === 'Delete' || event.key === 'Backspace') && this.selectedId) {
      this.deleteFrame(this.selectedId);
    }
  };

  private onKeyUp = (event: KeyboardEvent): void => {
    if (event.code === 'Space') this.spaceDown = false;
  };

  private deleteFrame(id: string): void {
    this.patchScene({ frames: this.scene.frames.filter(frame => frame.id !== id) });
    if (this.selectedId === id) this.selectedId = null;
  }

  /** Background gestures: pan, create a note, start a stroke, or clear the selection. */
  private onViewportDown = (event: PointerEvent): void => {
    if ((event.target as HTMLElement).closest('.frame, .toolbar')) return;
    const panning = event.button === 1 || this.spaceDown || this.tool === 'hand';
    const start = { px: event.clientX, py: event.clientY, ...this.scene.viewport };
    const el = this.viewportEl;

    if (panning) {
      event.preventDefault();
      el.setPointerCapture(event.pointerId);
      const move = (e: PointerEvent) => this.setViewport({ zoom: start.zoom, x: start.x + e.clientX - start.px, y: start.y + e.clientY - start.py });
      this.track(el, event, move);
      return;
    }

    if (event.button !== 0) return;

    if (this.tool === 'note') {
      const at = this.toWorld(event.clientX, event.clientY);
      this.addNote(at.x - 100, at.y - 20);
      this.tool = 'select';
      return;
    }

    if (this.tool === 'draw') {
      event.preventDefault();
      el.setPointerCapture(event.pointerId);
      const at = this.toWorld(event.clientX, event.clientY);
      const id = newId();
      const points: [number, number][] = [[at.x, at.y]];
      this.patchScene({ strokes: [...this.scene.strokes, { id, color: this.inkColor, width: 3, points }] });
      const move = (e: PointerEvent) => {
        const p = this.toWorld(e.clientX, e.clientY);
        const last = points[points.length - 1];
        if (Math.hypot(p.x - last[0], p.y - last[1]) * this.scene.viewport.zoom < 2) return;
        points.push([Math.round(p.x * 10) / 10, Math.round(p.y * 10) / 10]);
        this.patchScene({ strokes: this.scene.strokes.map(s => (s.id === id ? { ...s, points: [...points] } : s)) });
      };
      this.track(el, event, move);
      return;
    }

    if (this.tool === 'select') {
      this.selectedId = null;
      (document.activeElement as HTMLElement | null)?.blur();
    }
  };

  /** Run `move` for the rest of this pointer's gesture. */
  private track(el: HTMLElement, down: PointerEvent, move: (event: PointerEvent) => void): void {
    const up = (event: PointerEvent) => {
      if (event.pointerId !== down.pointerId) return;
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', up);
      this.scheduleCommit();
    };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
  }

  private onFrameDown(frame: Frame): void {
    this.selectedId = frame.id;
    this.raise(frame.id);
  }

  private startDrag(frame: Frame, event: PointerEvent): void {
    if (event.button !== 0 || (event.target as HTMLElement).closest('button')) return;
    const handle = event.currentTarget as HTMLElement;
    handle.setPointerCapture(event.pointerId);
    const { zoom } = this.scene.viewport;
    const start = { px: event.clientX, py: event.clientY, x: frame.x, y: frame.y };
    this.track(handle, event, e =>
      this.patchFrame(frame.id, { x: start.x + (e.clientX - start.px) / zoom, y: start.y + (e.clientY - start.py) / zoom })
    );
  }

  private startResize(frame: Frame, event: PointerEvent): void {
    event.stopPropagation();
    const handle = event.currentTarget as HTMLElement;
    handle.setPointerCapture(event.pointerId);
    const { zoom } = this.scene.viewport;
    const start = { px: event.clientX, py: event.clientY, w: frame.w, h: frame.kind === 'note' ? frame.h : 0 };
    this.track(handle, event, e => {
      const patch: Partial<NoteFrame> = { w: Math.max(MIN_W, start.w + (e.clientX - start.px) / zoom) };
      if (frame.kind === 'note') patch.h = Math.max(MIN_W * 0.6, start.h + (e.clientY - start.py) / zoom);
      this.patchFrame(frame.id, patch);
    });
  }

  private erase(id: string, event: PointerEvent): void {
    if (this.tool === 'erase' && (event.type === 'pointerdown' || event.buttons & 1)) {
      this.patchScene({ strokes: this.scene.strokes.filter(stroke => stroke.id !== id) });
    }
  }

  private download(frame: ItemFrame): void {
    const xml = this.handles.get(frame.id)?.exportXml?.();
    if (!xml) return;
    const url = URL.createObjectURL(new Blob([xml], { type: 'application/xml' }));
    Object.assign(document.createElement('a'), { href: url, download: `${frame.title || 'item'}.xml` }).click();
    URL.revokeObjectURL(url);
  }

  // ---- rendering ----------------------------------------------------------------------------------------

  private renderFrame(frame: Frame) {
    const selected = frame.id === this.selectedId;
    const style = `left:${frame.x}px;top:${frame.y}px;width:${frame.w}px;z-index:${frame.z ?? 0};${
      frame.kind === 'note' ? `height:${frame.h}px;--note:${frame.color};` : ''
    }`;
    return html`
      <div
        class="frame ${frame.kind}"
        data-id=${frame.id}
        data-selected=${selected ? 'true' : 'false'}
        style=${style}
        @pointerdown=${() => this.onFrameDown(frame)}
      >
        <div class="frame-bar" @pointerdown=${(e: PointerEvent) => this.startDrag(frame, e)}>
          <span class="frame-title">${frame.kind === 'item' ? frame.title : 'Note'}</span>
          ${frame.kind === 'note'
            ? html`<span class="swatches"
                >${NOTE_COLORS.map(
                  color => html`<button
                    class="swatch"
                    style="background:${color}"
                    title="Note colour"
                    @click=${() => this.patchFrame(frame.id, { color })}
                  ></button>`
                )}</span
              >`
            : html`<button title="Download QTI XML" @click=${() => this.download(frame)}>⤓</button>`}
          <button title="Remove" @click=${() => this.deleteFrame(frame.id)}>✕</button>
        </div>
        ${frame.kind === 'note'
          ? html`<textarea
              class="note-text"
              placeholder="Write a note…"
              .value=${live(frame.text)}
              @input=${(e: Event) => this.patchFrame(frame.id, { text: (e.target as HTMLTextAreaElement).value })}
            ></textarea>`
          : html`<div class="frame-body"></div>`}
        <div class="resize" title="Resize" @pointerdown=${(e: PointerEvent) => this.startResize(frame, e)}></div>
      </div>
    `;
  }

  protected override render() {
    const { x, y, zoom } = this.scene.viewport;
    const moving = this.spaceDown ? 'true' : 'false';
    return html`
      <div
        class="viewport"
        data-tool=${this.tool}
        data-space=${moving}
        style="--zoom:${zoom};background-position:${x}px ${y}px;background-size:${24 * zoom}px ${24 * zoom}px"
        @pointerdown=${this.onViewportDown}
        @scroll=${(e: Event) => ((e.currentTarget as HTMLElement).scrollTo(0, 0), undefined)}
      >
        <div class="world" style="transform:translate(${x}px,${y}px) scale(${zoom})">
          ${repeat(this.scene.frames, frame => frame.id, frame => this.renderFrame(frame))}
          <svg class="ink" width="1" height="1">
            ${this.scene.strokes.map(
              stroke => svg`<path
                d=${strokePath(stroke.points)}
                stroke=${stroke.color}
                stroke-width=${stroke.width}
                @pointerdown=${(e: PointerEvent) => this.erase(stroke.id, e)}
                @pointerover=${(e: PointerEvent) => this.erase(stroke.id, e)}
              />`
            )}
          </svg>
        </div>
        ${this.renderToolbar()}
      </div>
    `;
  }

  private renderToolbar() {
    return html`
      <div class="toolbar" role="toolbar" aria-label="Canvas tools">
        ${TOOLS.map(
          t => html`<button
            class="tool"
            title=${t.title}
            aria-pressed=${this.tool === t.tool ? 'true' : 'false'}
            @click=${() => (this.tool = t.tool)}
          >
            ${t.label}
          </button>`
        )}
        ${this.tool === 'draw'
          ? html`<span class="swatches"
              >${INK_COLORS.map(
                color => html`<button
                  class="swatch"
                  style="background:${color}"
                  aria-pressed=${this.inkColor === color ? 'true' : 'false'}
                  title="Ink colour"
                  @click=${() => (this.inkColor = color)}
                ></button>`
              )}</span
            >`
          : nothing}
        <span class="sep"></span>
        <select
          aria-label="Add item"
          @change=${(e: Event) => {
            const select = e.target as HTMLSelectElement;
            const entry = this.catalog.find(c => c.href === select.value);
            if (entry) this.addItem(entry);
            select.value = '';
          }}
        >
          <option value="">+ Add item…</option>
          ${this.catalog.map(entry => html`<option value=${entry.href}>${entry.label}</option>`)}
        </select>
        <span class="sep"></span>
        <button title="Zoom out" @click=${() => this.zoomCentered(1 / 1.25)}>−</button>
        <button class="zoom-label" title="Reset to 100%" @click=${() => this.zoomCentered(1 / this.scene.viewport.zoom)}>
          ${Math.round(this.scene.viewport.zoom * 100)}%
        </button>
        <button title="Zoom in" @click=${() => this.zoomCentered(1.25)}>+</button>
        <button title="Zoom to fit" @click=${() => this.zoomToFit()}>⤢</button>
      </div>
    `;
  }

  private zoomCentered(factor: number): void {
    const box = this.viewportEl.getBoundingClientRect();
    this.zoomAt(box.left + box.width / 2, box.top + box.height / 2, factor);
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'qti-canvas': QtiCanvas;
  }
}
