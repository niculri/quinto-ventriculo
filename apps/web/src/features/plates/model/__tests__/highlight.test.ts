// The words of a search in bold inside a label.
import { describe, expect, it } from 'vitest';
import { highlightParts } from '../highlight';

const bold = (text: string, query: string) =>
  highlightParts(text, query)
    .filter((p) => p.bold)
    .map((p) => p.text);

describe('highlightParts', () => {
  it('finds each word from the start of a word, without accents or case, as the label writes it', () => {
    expect(bold('Nervio frénico derecho', 'nervio frenico')).toEqual(['Nervio frénico']);
    expect(bold('Ramo del nervio frénico', 'FRENICO')).toEqual(['frénico']);
    expect(bold('Arteria subclavia', 'subcl')).toEqual(['subclavia']);
    expect(bold('Músculo infraespinoso', 'espinoso')).toEqual([]);
  });

  it('skips a letter alone and keeps the rest of the label in order', () => {
    expect(highlightParts('Vena cava superior', 'v cava')).toEqual([
      { text: 'Vena ', bold: false, at: 0 },
      { text: 'cava', bold: true, at: 5 },
      { text: ' superior', bold: false, at: 9 },
    ]);
  });

  it('joins words with only spaces between them, and a label without the words has no bold', () => {
    expect(bold('Arteria carótida común izquierda', 'carotida izquierda')).toEqual([
      'carótida',
      'izquierda',
    ]);
    expect(bold('Arteria carótida común', 'arteria carotida')).toEqual(['Arteria carótida']);
    expect(highlightParts('Hígado', 'bazo')).toEqual([{ text: 'Hígado', bold: false, at: 0 }]);
  });

  it('a word searched twice, or with its start, is bold once', () => {
    expect(highlightParts('Nervio frénico', 'nervio nerv')).toEqual([
      { text: 'Nervio', bold: true, at: 0 },
      { text: ' frénico', bold: false, at: 6 },
    ]);
  });
});
