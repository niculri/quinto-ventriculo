// Anatomical words the writing mode knows besides the gymkana's.
import { describe, expect, it } from 'vitest';
import { anotherAnatomyWord } from '../anatomy';

describe('anotherAnatomyWord', () => {
  it('tells two anatomical words apart', () => {
    expect(anotherAnatomyWord('maxilar', 'axilar')).toBe(true);
    expect(anotherAnatomyWord('traqueal', 'braquial')).toBe(true);
  });

  it('takes two spellings of one word for the same word', () => {
    expect(anotherAnatomyWord('lagrimal', 'lacrimal')).toBe(false);
    expect(anotherAnatomyWord('lacrimal', 'lagrimal')).toBe(false);
    expect(anotherAnatomyWord('major', 'mayor')).toBe(false);
    expect(anotherAnatomyWord('aerolar', 'areolar')).toBe(false);
    expect(anotherAnatomyWord('sesamoide', 'sesamoideo')).toBe(false);
  });

  it('leaves out a rare word one slip from a frequent one, which written for it is still another word', () => {
    expect(anotherAnatomyWord('lago', 'largo')).toBe(false);
    expect(anotherAnatomyWord('largo', 'lago')).toBe(true);
  });

  it('knows nothing of a word that is no anatomical word near another one', () => {
    expect(anotherAnatomyWord('radical', 'radial')).toBe(false);
    expect(anotherAnatomyWord('axiliar', 'axilar')).toBe(false);
  });

  it('knows the word written even when the name has a word it does not know', () => {
    expect(anotherAnatomyWord('coroides', 'korvo')).toBe(true);
  });
});
