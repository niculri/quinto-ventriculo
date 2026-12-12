// A gymkana's regions and sources as studying counts them: what a card is of, what is left of a figure, and the choice.
import { describe, expect, it } from 'vitest';
import { addFacets, chosenFacets, chosenOf, facetChosen, restricts } from '../facets';

const all = { regions: null, sources: null };
const brazo = { regions: new Set(['brazo']), sources: null };

describe('facetChosen', () => {
  it('a card without a region or a source is of every one; with one, of those chosen', () => {
    expect(facetChosen(brazo, {})).toBe(true);
    expect(facetChosen(brazo, { region: null, source: 'Libro' })).toBe(true);
    expect(facetChosen(brazo, { region: 'brazo' })).toBe(true);
    expect(facetChosen(brazo, { region: 'mano' })).toBe(false);
    expect(facetChosen({ regions: null, sources: new Set(['Libro']) }, { source: 'Fotos' })).toBe(
      false,
    );
    expect(facetChosen(all, { region: 'mano', source: 'Fotos' })).toBe(true);
    expect([restricts(all), restricts(brazo)]).toEqual([false, true]);
  });
});

describe('chosenFacets', () => {
  const facets = [
    { region: 'brazo', source: null, by: [3, 1, 0] as [number, number, number] },
    { region: 'mano', source: 'Libro', by: [2, 2, 1] as [number, number, number] },
  ];

  it('takes out the figures of the regions and sources not chosen', () => {
    expect(chosenFacets([10, 5, 1], facets, brazo)).toEqual([8, 3, 0]);
  });

  it('leaves the figure as it is without a choice or without the split', () => {
    expect(chosenFacets([10, 5, 1], facets, all)).toEqual([10, 5, 1]);
    expect(chosenFacets([10, 5, 1], undefined, brazo)).toEqual([10, 5, 1]);
  });
});

describe('chosenOf', () => {
  const existing = new Set(['brazo', 'mano']);

  it('keeps the saved ones that exist; nothing saved or none left is every one', () => {
    expect(chosenOf(['brazo', 'codo'], existing)).toEqual(new Set(['brazo']));
    expect(chosenOf(undefined, existing)).toBeNull();
    expect(chosenOf(['codo'], existing)).toBeNull();
    expect(chosenOf([], existing)).toBeNull();
  });
});

describe('addFacets', () => {
  it('adds or takes out the figures of the same region and source', () => {
    const into = addFacets(new Map(), [{ region: 'brazo', by: [1, 2, 3] }]);
    addFacets(into, [
      { region: 'brazo', source: null, by: [1, 0, 0] },
      { source: 'Libro', by: [0, 0, 1] },
    ]);
    addFacets(into, [{ region: 'brazo', by: [0, 1, 0] }], -1);
    addFacets(into, undefined);
    expect([...into.values()]).toEqual([
      { region: 'brazo', source: null, by: [2, 1, 3] },
      { region: null, source: 'Libro', by: [0, 0, 1] },
    ]);
  });
});
