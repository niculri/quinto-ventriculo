// The browser copy's figures by region and source: a faceted card without a priority counts as 1, the retired and the
// unfaceted ones do not count, and the rows come in the database's order.
import { describe, expect, it } from 'vitest';
import type { StoredCard } from '@qv/schema/user';
import { localHomeFacets, localProgressFacets } from '../localFacets';

const card = (noteGuid: string, over: Partial<StoredCard>) =>
  ({
    noteGuid,
    ord: 0,
    deckId: 'd',
    phase: 'review',
    suspended: false,
    ...over,
  }) as StoredCard;

describe('localFacets', () => {
  it('tallies by region and source, none first, and a card without a priority as of 1', () => {
    const cards = [
      card('a', { region: 'mano', source: 'Libro', priority: 2 }),
      card('f', { region: 'mano', source: 'Libro', priority: 3 }),
      card('b', { region: 'brazo' }),
      card('c', { source: 'Fotos', phase: 'new', suspended: true }),
      card('d', { region: 'brazo', retiredAt: '2026-12-01T00:00:00.000Z' }),
      card('e', {}),
    ];
    expect(localProgressFacets(cards).get('d')).toEqual([
      { region: null, source: 'Fotos', seen: [0, 0, 0], newSuspended: [1, 0, 0] },
      { region: 'brazo', source: null, seen: [1, 0, 0], newSuspended: [0, 0, 0] },
      { region: 'mano', source: 'Libro', seen: [0, 1, 1], newSuspended: [0, 0, 0] },
    ]);
    const home = localHomeFacets(cards, () => ({
      seen: 1,
      hiddenNew: 0,
      suspended: 0,
      recall: 0.5,
    }));
    expect(home.get('d')?.map((f) => [f.region, f.source, f.seen])).toEqual([
      [null, 'Fotos', [1, 0, 0]],
      ['brazo', null, [1, 0, 0]],
      ['mano', 'Libro', [0, 1, 1]],
    ]);
  });

  it('a copy without faceted cards has no rows', () => {
    expect(localProgressFacets([card('e', {})]).size).toBe(0);
  });
});
