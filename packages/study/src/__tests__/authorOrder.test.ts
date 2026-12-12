// The new cards of an assessment in the author's order, simulated with the real queue: every p1 first, whatever its
// deck, in simple mode and with the author's untouched presets; a student's own preset and old content keep theirs.
import { entriesOf } from '@qv/srs';
import type { CardSummary } from '@qv/schema/anki';
import { describe, expect, it } from 'vitest';
import { cardsPlaced, inAuthorOrder } from '../authorOrder';
import { buildQueue, configsFor } from '../scheduler';
import { ASSESSMENT, NOON, UNIT1, UNIT2, makeData, summary } from './studyData';

/** As the importer places them: priority, then the package (U1 is the manifest's first), then its order. */
const placed = (
  note: string,
  ord: number,
  deckId: string,
  priority: number,
  rank: number,
): CardSummary => ({
  ...summary(note, ord, deckId),
  priority,
  position: priority * 100_000_000 + (deckId === UNIT1 ? 0 : 100_000) + rank,
});

const CARDS = [
  placed('a', 0, UNIT1, 1, 0),
  placed('a', 1, UNIT1, 3, 1),
  placed('b', 0, UNIT1, 3, 2),
  placed('c', 0, UNIT1, 2, 3),
  placed('d', 0, UNIT2, 1, 0),
  placed('e', 0, UNIT2, 2, 1),
];

const unplaced = CARDS.map(({ priority: _p, position: _q, ...c }) => c);

const order = (data: ReturnType<typeof makeData>) =>
  entriesOf(buildQueue(data, ASSESSMENT, NOON)).map((e) => `${e.noteGuid}/${e.ord}`);

/** The student studies the three priorities (by default, p3 does not come). */
const everyPriority = (data: ReturnType<typeof makeData>) => ({
  ...data,
  plan: {
    ...data.plan,
    assessments: [{ deckId: ASSESSMENT, newPerDay: null, priorities: [1, 2, 3] as (1 | 2 | 3)[] }],
  },
});

const fullAnki = (over: Partial<ReturnType<typeof makeData>> = {}) => {
  const base = everyPriority(makeData({ rootId: ASSESSMENT, cards: CARDS }));
  return { ...base, prefs: { ...base.prefs, fullAnki: true }, ...over };
};

describe('the new cards of an assessment in the author’s order', () => {
  it('simple mode gives every p1 first, then p2, then p3, whatever their deck; a note’s sibling comes in its place', () => {
    expect(order(everyPriority(makeData({ rootId: ASSESSMENT, cards: CARDS })))).toEqual([
      'a/0',
      'd/0',
      'c/0',
      'e/0',
      'a/1',
      'b/0',
    ]);
  });

  it('by default the student studies p1 and p2: the p3 do not come', () => {
    expect(order(makeData({ rootId: ASSESSMENT, cards: CARDS }))).toEqual([
      'a/0',
      'd/0',
      'c/0',
      'e/0',
    ]);
  });

  it('an assessment with cards only of 3 gives them by default, and not once the student chose', () => {
    const only3 = CARDS.map((c) => ({ ...c, priority: 3 }));
    const base = makeData({ rootId: ASSESSMENT, cards: only3 });
    const counted = (data: typeof base) => ({
      ...data,
      decks: data.decks.map((d) => {
        const own = only3.filter((c) => c.deckId === d.id).length;
        return { ...d, ownCards: own, ownByPriority: [0, 0, own] as [number, number, number] };
      }),
    });
    expect(order(counted(base))).toHaveLength(6);
    const chose = {
      ...base,
      plan: {
        ...base.plan,
        assessments: [{ deckId: ASSESSMENT, newPerDay: null, priorities: [1, 2] as (1 | 2 | 3)[] }],
      },
    };
    expect(order(counted(chose))).toEqual([]);
    // Content of before, which does not say how many of each there are: 1 and 2, as always.
    expect(order(base)).toEqual([]);
  });

  it('content without positions keeps the decks one after the other, as before', () => {
    expect(order(makeData({ rootId: ASSESSMENT, cards: unplaced }))).toEqual([
      'a/0',
      'b/0',
      'c/0',
      'd/0',
      'e/0',
      'a/1',
    ]);
  });

  it('advanced mode with the author’s presets as they come follows the author too, siblings and all', () => {
    expect(order(fullAnki())).toEqual(['a/0', 'd/0', 'c/0', 'e/0', 'a/1', 'b/0']);
  });

  it('a preset of the student’s own keeps its gather, inside each deck in the author’s order', () => {
    const data = fullAnki({
      presets: [
        {
          id: 'mine',
          name: 'Mío',
          replaces: null,
          config: { newPerDay: 9999, reviewsPerDay: 9999 },
          updatedAt: '',
        },
      ],
      settings: [{ deckId: ASSESSMENT, presetId: 'mine', authorPreset: null }],
    });
    expect(order(data)).toEqual(['a/0', 'c/0', 'b/0', 'd/0', 'e/0', 'a/1']);
  });

  const replaced = (config: Record<string, unknown>) =>
    fullAnki({
      presets: [{ id: 'mine', name: 'Default', replaces: 'Default', config, updatedAt: '' }],
    });

  it('the author’s preset edited in something else still follows the author: only its numbers change', () => {
    const data = replaced({ newPerDay: 9999, reviewsPerDay: 9999, learnSteps: [5] });
    expect(order(data)).toEqual(order(fullAnki()));
    expect(configsFor(data, NOON).get(ASSESSMENT)!.newCardGatherPriority).toBe('lowestPosition');
  });

  it('the author’s preset whose gathering or sorting the student changed keeps the student’s choice', () => {
    const gathered = replaced({ newCardGatherPriority: 'randomNotes' });
    expect(configsFor(gathered, NOON).get(ASSESSMENT)!.newCardGatherPriority).toBe('randomNotes');
    const sorted = replaced({ newCardSortOrder: 'noSort' });
    expect(configsFor(sorted, NOON).get(ASSESSMENT)).toMatchObject({
      newCardGatherPriority: 'deck',
      newCardSortOrder: 'noSort',
    });
  });
});

describe('when the cards are placed', () => {
  it('only when there are cards and every one has a position', () => {
    expect(cardsPlaced(CARDS)).toBe(true);
    expect(cardsPlaced([])).toBe(false);
    expect(cardsPlaced([...CARDS, summary('z', 0, UNIT2)])).toBe(false);
    expect(cardsPlaced([{ ...summary('z', 0, UNIT2), position: null }])).toBe(false);
  });

  it('the decks that follow the author gather by position and keep that order; the others are left as they are', () => {
    const data = makeData({ rootId: ASSESSMENT, cards: unplaced });
    const configs = configsFor(data, NOON);
    const out = inAuthorOrder(configs, (id) => id === UNIT2);
    expect(out.get(UNIT2)).toMatchObject({
      newCardGatherPriority: 'lowestPosition',
      newCardSortOrder: 'noSort',
    });
    expect(out.get(UNIT1)).toBe(configs.get(UNIT1));
  });
});
