// The rows by region and source of deck_progress() and home_counts(), gathered as @qv/study counts them.
import { describe, expect, it } from 'vitest';
import { homeFacets, progressFacets } from '../facetFigures';

describe('facetFigures', () => {
  it('puts each priority of a region and source in its place; no rows give none', () => {
    expect(
      progressFacets([
        ['brazo', null, 1, 2, 0],
        ['brazo', null, 3, 1, 4],
      ]),
    ).toEqual([{ region: 'brazo', source: null, seen: [2, 0, 1], newSuspended: [0, 0, 4] }]);
    expect(progressFacets([])).toEqual([]);
    expect(homeFacets([['d', null, 'Fotos', 2, 1, 2, 3, 0.5]]).get('d')).toEqual([
      {
        region: null,
        source: 'Fotos',
        seen: [0, 1, 0],
        hiddenNew: [0, 2, 0],
        suspended: [0, 3, 0],
        recall: [0, 0.5, 0],
      },
    ]);
  });
});
