// The full screen's sizes: the one that fits the window when it opens, and a step either way.
import { describe, expect, it } from 'vitest';
import { ZOOMS, fitZoom, stepZoom } from '../zoom';

describe('zoom', () => {
  it('opens at the largest step that fits the height, never under the smallest', () => {
    expect(fitZoom(1200, 800)).toBe(1);
    expect(fitZoom(900, 800)).toBe(0.8);
    expect(fitZoom(300, 800)).toBe(ZOOMS[0]);
  });

  it('goes one step either way and stops at the ends', () => {
    expect(stepZoom(0.8, 1)).toBe(0.9);
    expect(stepZoom(0.8, -1)).toBe(0.7);
    expect(stepZoom(1, 1)).toBeNull();
    expect(stepZoom(0.5, -1)).toBeNull();
  });
});
