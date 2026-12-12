// Other readings of an answer: a space or a hyphen too many or too few, and little words written fast.
import { describe, expect, it } from 'vitest';
import { spacings, withoutLittleWords } from '../spacing';

const words = new Set([
  'musculo',
  'esternocleidomastoideo',
  'arteria',
  'axilar',
  'recto',
  'lateral',
]);

describe('spacings', () => {
  it('joins two or three words into one of the names, slips included', () => {
    expect(spacings(['esterno', 'cleidomastoideo'], [words])).toEqual([['esternocleidomastoideo']]);
    expect(spacings(['esterno', 'cleido', 'mastodeo'], [words])).toEqual([
      ['esternocleidomastodeo'],
    ]);
    expect(spacings(['vena', 'cava'], [words])).toEqual([]);
    expect(spacings(['no', 'axilar'], [words])).toEqual([]);
    expect(spacings(['exter', 'nocleidomastodeo'], [words])).toEqual([]);
  });

  it('cuts a word that is none of the names in two that are, on either side', () => {
    expect(spacings(['arteriaaxilar'], [words])).toEqual([['arteria', 'axilar']]);
    expect(spacings(['rectolatreal'], [words])).toEqual([['recto', 'latreal']]);
    expect(spacings(['rctolateral'], [new Set(), words])).toEqual([['rcto', 'lateral']]);
    expect(spacings(['axilar', 'recto'], [words])).toEqual([]);
    expect(spacings(['xyzaxilar', 'otro'], [words])).toEqual([]);
  });
});

describe('withoutLittleWords', () => {
  const names = [new Set(['tendon', 'tendones', 'musculo', 'cuerpo', 'clavicula', 'ala'])];

  it('takes out a little word with a slip, or made of little words, between two others', () => {
    expect(withoutLittleWords(['tendon', 'dle', 'musculo'], names)).toEqual(['tendon', 'musculo']);
    expect(withoutLittleWords(['cuerpo', 'delas', 'clavicula'], names)).toEqual([
      'cuerpo',
      'clavicula',
    ]);
    expect(withoutLittleWords(['dle', 'musculo', 'dle'], names)).toBeUndefined();
    expect(withoutLittleWords(['cuerpo', 'ala', 'clavicula'], names)).toBeUndefined();
    expect(withoutLittleWords(['cuerpo', 'xi', 'clavicula'], names)).toBeUndefined();
  });

  it('unglues the little words from a word of the names, if it is no slip of another', () => {
    expect(withoutLittleWords(['delmusculo', 'cuerpodela'], names)).toEqual(['musculo', 'cuerpo']);
    expect(withoutLittleWords(['tendondel', 'musculo'], names)).toBeUndefined();
    expect(withoutLittleWords(['derecho', 'musculo'], names)).toBeUndefined();
  });
});
