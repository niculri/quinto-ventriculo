// Tests of HTML as one line of text: tags and entities go, a line break or a block's end leaves a space.
import { describe, expect, it } from 'vitest';
import { plainText } from '../cover';

describe('plainText', () => {
  it('drops the tags and decodes the entities', () => {
    expect(plainText('Certamen <b>2025</b> &amp; 2024')).toBe('Certamen 2025 & 2024');
  });

  it('a line break or the end of a block is a space, and the spaces are one', () => {
    expect(plainText('¿Cuáles?<br>1. Uno<br/>2. Dos')).toBe('¿Cuáles? 1. Uno 2. Dos');
    expect(plainText('<p>Uno</p><ul><li>dos</li><li>tres</li></ul>')).toBe('Uno dos tres');
    expect(plainText('  a \n  b ')).toBe('a b');
  });
});
