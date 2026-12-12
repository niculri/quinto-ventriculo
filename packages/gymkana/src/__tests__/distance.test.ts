// How far a written word is from another, swaps included, and how many slips each word forgives.
import { describe, expect, it } from 'vitest';
import { editDistance, tolerance } from '../distance';

describe('editDistance', () => {
  it('counts insertions, deletions, changes and two letters swapped as one each', () => {
    expect(editDistance('', 'abc')).toBe(3);
    expect(editDistance('abc', '')).toBe(3);
    expect(editDistance('recto', 'recto')).toBe(0);
    expect(editDistance('lateal', 'lateral')).toBe(1);
    expect(editDistance('kitten', 'sitting')).toBe(3);
    expect(editDistance('radail', 'radial')).toBe(1);
    expect(editDistance('nervoi', 'nervio')).toBe(1);
    expect(editDistance('eternocelidomastoideo', 'esternocleidomastoideo')).toBe(2);
    expect(editDistance('ca', 'abc')).toBe(3);
  });
});

describe('tolerance', () => {
  it('forgives nothing up to three letters or in a number, one up to seven, two from eight', () => {
    expect(tolerance('pie')).toBe(0);
    expect(tolerance('codo')).toBe(1);
    expect(tolerance('lateral')).toBe(1);
    expect(tolerance('vertebral')).toBe(2);
    expect(tolerance('viii')).toBe(0);
    expect(tolerance('t12')).toBe(0);
  });
});
