// Tests the kind of device of a usage event: a mouse is a computer; with the finger, by the screen's short side.
import { describe, expect, it } from 'vitest';
import { deviceOf } from '../device';

describe('deviceOf', () => {
  it.each([
    [{ shortSide: 390, coarsePointer: true }, 'phone'],
    [{ shortSide: 599, coarsePointer: true }, 'phone'],
    [{ shortSide: 600, coarsePointer: true }, 'tablet'],
    [{ shortSide: 820, coarsePointer: true }, 'tablet'],
    [{ shortSide: 390, coarsePointer: false }, 'computer'],
    [{ shortSide: 1080, coarsePointer: false }, 'computer'],
  ] as const)('%o is a %s', (screen, device) => {
    expect(deviceOf(screen)).toBe(device);
  });
});
