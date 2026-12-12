// Tests of which questions go into a round: «Cuáles preguntas» and the sample at random.
import { describe, expect, it } from 'vitest';
import { seededRandom, shuffled } from '../round';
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

describe('a sample with sets', () => {
  const ids = ['a', 'p1', 'p2', 'b', 'c', 'm1', 'm2', 'm3', 'd', 'e'];
  const setOf = (id: string) => (id.length > 1 ? id[0] : undefined);
  const whole = (s: string[]) =>
    ['p', 'm'].every((set) => {
      const mine = s.filter((id) => setOf(id) === set);
      return !mine.length || mine.length === ids.filter((id) => setOf(id) === set).length;
    });

  it('takes a set whole or not at all, never more than asked and at most a set short of it', () => {
    for (let seed = 0; seed < 40; seed++) {
      const s = sample(ids, 6, seededRandom(seed), setOf);
      expect(whole(s)).toBe(true);
      expect(s.length).toBeLessThanOrEqual(6);
      expect(s.length).toBeGreaterThanOrEqual(4);
      expect(s).toEqual(ids.filter((id) => s.includes(id)));
    }
  });

  it('a round of sets alone is never empty, even when one is bigger than the number asked', () => {
    const sets = ['m1', 'm2', 'm3', 'p1', 'p2'];
    for (let seed = 0; seed < 10; seed++) {
      const s = sample(sets, 1, seededRandom(seed), setOf);
      expect(s.length).toBeGreaterThan(0);
      expect(whole(s)).toBe(true);
    }
  });

  it('without sets, the same sample as before: the first `count` of the items shuffled, in their order', () => {
    const items = Array.from({ length: 30 }, (_, i) => String(i));
    for (let seed = 0; seed < 10; seed++) {
      const picked = new Set(shuffled(items, seededRandom(seed)).slice(0, 10));
      const before = items.filter((id) => picked.has(id));
      expect(sample(items, 10, seededRandom(seed))).toEqual(before);
      expect(sample(items, 10, seededRandom(seed), () => undefined)).toEqual(before);
    }
  });
});
