/** Serializable canvas scene. Coordinates are world units; the viewport maps them to the screen. */

export type Tool = 'select' | 'hand' | 'note' | 'draw' | 'erase';

export interface Viewport {
  x: number;
  y: number;
  zoom: number;
}

interface FrameBase {
  id: string;
  x: number;
  y: number;
  w: number;
  /** Stacking order; raised on selection. */
  z?: number;
}

/** A QTI item: a live ProseMirror editor. Height follows the content. */
export interface ItemFrame extends FrameBase {
  kind: 'item';
  href: string;
  title: string;
  /** Latest ProseMirror document (JSON) so edits survive a reload. */
  doc?: unknown;
}

/** A sticky note. */
export interface NoteFrame extends FrameBase {
  kind: 'note';
  h: number;
  text: string;
  color: string;
}

export type Frame = ItemFrame | NoteFrame;

export interface Stroke {
  id: string;
  color: string;
  width: number;
  points: [number, number][];
}

export interface Scene {
  viewport: Viewport;
  frames: Frame[];
  strokes: Stroke[];
}

export const emptyScene = (): Scene => ({ viewport: { x: 0, y: 0, zoom: 1 }, frames: [], strokes: [] });

export const newId = (): string => Math.random().toString(36).slice(2, 10);

export const NOTE_COLORS = ['#fff3a3', '#ffd3b6', '#c7f0d8', '#cfe3ff', '#f3d1f4'];
export const INK_COLORS = ['#1b1f24', '#dc2626', '#2563eb', '#16a34a'];

/** Smooth a polyline into an SVG path using quadratic curves through segment midpoints. */
export function strokePath(points: [number, number][]): string {
  if (points.length === 0) return '';
  const [first, ...rest] = points;
  if (rest.length === 0) return `M${first[0]} ${first[1]}h0.01`;
  let d = `M${first[0]} ${first[1]}`;
  for (let i = 0; i < rest.length - 1; i++) {
    const [x, y] = rest[i];
    const [nx, ny] = rest[i + 1];
    d += `Q${x} ${y} ${(x + nx) / 2} ${(y + ny) / 2}`;
  }
  const last = rest[rest.length - 1];
  return `${d}L${last[0]} ${last[1]}`;
}
