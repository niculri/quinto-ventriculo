// Tests how a decimal comma is told from the comma of a list.
import { describe, expect, it } from 'vitest';
import { decimalCommas } from '../decimalCommas';

describe('decimalCommas', () => {
  it('keeps a comma between two digits together, without the space of a list', () => {
    expect(decimalCommas('1,5+20,75')).toBe('1{,}5+20{,}75');
    expect(decimalCommas('1{,}5')).toBe('1{,}5');
    expect(decimalCommas('(5, 1)')).toBe('(5, 1)');
    expect(decimalCommas('f(x,2)')).toBe('f(x,2)');
  });

  it('leaves the chemical commands alone: they read their own commas', () => {
    expect(decimalCommas('\\pu{1,5 mol/L}=1,5')).toBe('\\pu{1,5 mol/L}=1{,}5');
    expect(decimalCommas('\\ce{A_{1,2} B}+1,2')).toBe('\\ce{A_{1,2} B}+1{,}2');
  });
});
