// What the highlight draws over a plate: rectangles, rings with their name, and where each goes.
import { describe, expect, it } from 'vitest';
import { layerHeight, overlayShapes } from '../overlay';
import type { LitMark } from '../plateMarks';

const mark = (over: Partial<LitMark>): LitMark => ({
  id: 0,
  kind: 'label',
  box: [0.1, 0.2, 0.2, 0.05],
  text: 'Nervio vago',
  name: null,
  ...over,
});

describe('overlayShapes', () => {
  it('a label is its box in a layer 1000 wide, a little bigger; the current one is marked', () => {
    const [shape] = overlayShapes([mark({})], { width: 2000, height: 1000 }, 0, true);
    expect(layerHeight(2000, 1000)).toBe(500);
    expect(shape).toEqual({
      key: 0,
      current: true,
      kind: 'rect',
      rect: { x: 97, y: 97, w: 206, h: 31 },
      name: null,
    });
  });

  it('a number gets a ring and, with the names, a line to its name on the right when it fits', () => {
    const number = mark({
      kind: 'number',
      box: [0.1, 0.1, 0.02, 0.02],
      text: '1 · Nervio axilar',
      name: 'Nervio axilar',
    });
    const [shape] = overlayShapes([number], { width: 1000, height: 1000 }, -1, true);
    if (shape?.kind !== 'ring' || !shape.name) throw new Error('a ring with its name');
    expect([shape.cx, shape.cy, shape.r]).toEqual([110, 110, 17]);
    expect(shape.name.box.x).toBe(110 + 17 + 24);
    expect(shape.name.line).toEqual({ x1: 127, y1: 110, x2: 151, y2: 110 });
    expect(shape.name.text).toBe('Nervio axilar');
  });

  it('near the right edge the name goes on the left, and never out of the layer at the bottom', () => {
    const number = mark({
      kind: 'abbr',
      box: [0.95, 0.99, 0.02, 0.01],
      name: 'Vena cava superior',
    });
    const [shape] = overlayShapes([number], { width: 1000, height: 1000 }, -1, true);
    if (shape?.kind !== 'ring' || !shape.name) throw new Error('a ring with its name');
    expect(shape.name.box.x + shape.name.box.w).toBeLessThan(shape.cx);
    expect(shape.name.box.y + shape.name.box.h).toBeLessThanOrEqual(998);
  });

  it('without the names, a ring alone; a label the page does not draw gets its name only with them', () => {
    const number = mark({ kind: 'number', name: 'Nervio axilar' });
    const hidden = mark({ id: 2, name: 'Músculo redondo mayor' });
    const off = overlayShapes([number, hidden], { width: 1000, height: 1000 }, -1, false);
    expect(off.map((s) => s.name)).toEqual([null, null]);
    const on = overlayShapes([number, hidden], { width: 1000, height: 1000 }, -1, true);
    expect(on[1]?.name?.text).toBe('Músculo redondo mayor');
  });
});
