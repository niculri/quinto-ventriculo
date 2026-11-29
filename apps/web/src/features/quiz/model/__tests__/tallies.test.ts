// Tests of a results page's arithmetic: tallies by any key, the ones missed most and what was read in part.
import { describe, expect, it } from 'vitest';
import { HARDEST, cutOf, hardestOf, percent, tallyBy } from '../tallies';

describe('tallyBy', () => {
  it('counts each item under its key, right or not, and skips those without one', () => {
    const t = tallyBy(
      [
        { k: 'a', ok: true },
        { k: 'a', ok: false },
        { k: null, ok: true },
        { k: 'b', ok: true },
      ],
      (x) => x.k,
      (x) => x.ok,
    );
    expect([...t]).toEqual([
      ['a', { answered: 2, right: 1 }],
      ['b', { answered: 1, right: 1 }],
    ]);
  });
});

describe('hardestOf', () => {
  it('most misses first, then the larger share, then by name; never one always right; at most ten', () => {
    const tallies = new Map([
      ['x', { answered: 3, right: 1 }],
      ['y', { answered: 2, right: 0 }],
      ['z', { answered: 1, right: 0 }],
      ['w', { answered: 1, right: 0 }],
      ['ok', { answered: 4, right: 4 }],
      ...Array.from({ length: 12 }, (_, i) => [`m${i}`, { answered: 5, right: 4 }] as const),
    ]);
    const h = hardestOf(tallies, (k) => k);
    expect(h).toHaveLength(HARDEST);
    expect(h.slice(0, 4)).toEqual([
      { key: 'y', answered: 2, wrong: 2 },
      { key: 'x', answered: 3, wrong: 2 },
      { key: 'w', answered: 1, wrong: 1 },
      { key: 'z', answered: 1, wrong: 1 },
    ]);
    expect(h.map((m) => m.key)).not.toContain('ok');
  });
});

describe('cutOf and percent', () => {
  it('says which part of the history may have more', () => {
    const history = { rounds: [], answers: [] };
    expect(cutOf(history, { rounds: 1, answers: 1 })).toBeNull();
    expect(cutOf(history, { rounds: 0, answers: 1 })).toEqual({ rounds: 0, answers: null });
  });

  it('rounds as the rest of the site, and 0 without answers', () => {
    expect(percent({ answered: 0, right: 0 })).toBe(0);
    expect(percent({ answered: 3, right: 2 })).toBe(67);
  });
});
