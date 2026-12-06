// What the highlight draws over a plate, in a layer 1000 units wide: a rectangle over each written label, and a ring with
// a line to its name beside each number or abbreviation; a label the page does not draw gets its name written over it.
import type { LitMark } from './plateMarks';

export const LAYER_WIDTH = 1000;
const FONT = 15;
const BOX_HEIGHT = FONT + 14;
const GAP = 24;

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface NameShape {
  box: Rect;
  text: string;
  /** Where its text starts (its baseline). */
  at: { x: number; y: number };
}

export type Shape = { key: number; current: boolean } & (
  | { kind: 'rect'; rect: Rect; name: NameShape | null }
  | {
      kind: 'ring';
      cx: number;
      cy: number;
      r: number;
      name: (NameShape & { line: { x1: number; y1: number; x2: number; y2: number } }) | null;
    }
);

export const FONT_SIZE = FONT;

const boxWidth = (text: string) => Math.min(380, text.length * FONT * 0.56 + 18);

function namedBox(text: string, x: number, y: number): NameShape {
  const w = boxWidth(text);
  return {
    box: { x, y, w, h: BOX_HEIGHT },
    text,
    at: { x: x + 9, y: y + BOX_HEIGHT / 2 + FONT * 0.36 },
  };
}

/** The layer's height for an image of that size. */
export const layerHeight = (width: number, height: number) => (LAYER_WIDTH * height) / width;

export function overlayShapes(
  marks: readonly LitMark[],
  size: { width: number; height: number },
  current: number,
  withNames: boolean,
): Shape[] {
  const W = LAYER_WIDTH;
  const H = layerHeight(size.width, size.height);
  return marks.map((m, k) => {
    const [bx, by, bw, bh] = m.box;
    const c = { x: bx * W, y: by * H, w: bw * W, h: bh * H };
    const base = { key: m.id, current: k === current };
    if (m.kind !== 'number' && m.kind !== 'abbr') {
      const name =
        withNames && m.name ? namedBox(m.name, c.x, c.y + c.h / 2 - BOX_HEIGHT / 2) : null;
      return {
        ...base,
        kind: 'rect',
        rect: { x: c.x - 3, y: c.y - 3, w: c.w + 6, h: c.h + 6 },
        name,
      };
    }
    const cx = c.x + c.w / 2;
    const cy = c.y + c.h / 2;
    const r = Math.max(c.w, c.h) / 2 + 7;
    if (!withNames || !m.name) return { ...base, kind: 'ring', cx, cy, r, name: null };
    const w = boxWidth(m.name);
    const right = cx + r + GAP + w < W - 4;
    const x = right ? cx + r + GAP : cx - r - GAP - w;
    const y = Math.max(2, Math.min(H - BOX_HEIGHT - 2, cy - BOX_HEIGHT / 2));
    const line = {
      x1: right ? cx + r : cx - r,
      y1: cy,
      x2: right ? x : x + w,
      y2: y + BOX_HEIGHT / 2,
    };
    return { ...base, kind: 'ring', cx, cy, r, name: { ...namedBox(m.name, x, y), line } };
  });
}
