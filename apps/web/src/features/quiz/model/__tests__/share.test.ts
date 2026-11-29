// Tests of how a share of first attempts is told: the two minimums and Wilson's interval.
import { describe, expect, it } from 'vitest';
import { shareOf, wilson } from '../share';

describe('wilson', () => {
  it('gives the 95 % interval in whole percents, within 0 and 100', () => {
    expect(wilson(14, 20)).toEqual({ low: 48, high: 85 });
    expect(wilson(5, 10)).toEqual({ low: 24, high: 76 });
    expect(wilson(0, 20)).toEqual({ low: 0, high: 16 });
    expect(wilson(20, 20)).toEqual({ low: 84, high: 100 });
  });
});

describe('shareOf', () => {
  it('under 10, only how many; from 10, how many right; from 20, with the range', () => {
    expect(shareOf({ answered: 9, right: 9 })).toEqual({ kind: 'few', answered: 9 });
    expect(shareOf({ answered: 10, right: 7 })).toEqual({ kind: 'count', right: 7, answered: 10 });
    expect(shareOf({ answered: 19, right: 7 })).toMatchObject({ kind: 'count' });
    expect(shareOf({ answered: 20, right: 14 })).toEqual({
      kind: 'range',
      right: 14,
      answered: 20,
      low: 48,
      high: 85,
    });
  });
});
