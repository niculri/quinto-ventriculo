// Tests of which questions go into a round: «Cuáles preguntas» and the sample at random.
import { describe, expect, it } from 'vitest';
import { seededRandom } from '../round';
import { passesOnly, sample } from '../selection';

describe('«Cuáles preguntas»', () => {
  const seenRight = { seen: true, everWrong: false, lastWrong: false };
  const wrongOnce = { seen: true, everWrong: true, lastWrong: false };
  const wrongLast = { seen: true, everWrong: true, lastWrong: true };

  it('all of them, whatever was done', () => {
    for (const r of [undefined, seenRight, wrongOnce, wrongLast])
      expect(passesOnly('all', r)).toBe(true);
  });

  it('the never answered ones', () => {
    expect(passesOnly('unseen', undefined)).toBe(true);
    expect(passesOnly('unseen', { seen: false, everWrong: false, lastWrong: false })).toBe(true);
    expect(passesOnly('unseen', seenRight)).toBe(false);
  });

  it('the ones ever wrong, and the ones wrong the last time', () => {
    expect([undefined, seenRight, wrongOnce, wrongLast].map((r) => passesOnly('wrong', r))).toEqual(
      [false, false, true, true],
    );
    expect(
      [undefined, seenRight, wrongOnce, wrongLast].map((r) => passesOnly('wrongLast', r)),
    ).toEqual([false, false, false, true]);
  });
});

describe('a sample of the chosen ones', () => {
  const items = Array.from({ length: 30 }, (_, i) => i);

  it('takes that many, each once, in their own order', () => {
    const s = sample(items, 10, seededRandom(3));
    expect(s).toHaveLength(10);
    expect(new Set(s).size).toBe(10);
    expect(s).toEqual([...s].sort((a, b) => a - b));
  });

  it('is at random: not always the first ones', () => {
    const firsts = new Set(
      Array.from({ length: 5 }, (_, k) => sample(items, 10, seededRandom(k)).join()),
    );
    expect(firsts.size).toBeGreaterThan(1);
    expect(firsts.has(items.slice(0, 10).join())).toBe(false);
  });

  it('all of them with 0 or with more than there are', () => {
    expect(sample(items, 0)).toEqual(items);
    expect(sample(items, 50)).toEqual(items);
  });
});
