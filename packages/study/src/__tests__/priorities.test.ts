// Which priorities (and gymkana regions and sources) of each assessment are studied, and a deck's figures counted
// only in them.
import { describe, expect, it } from 'vitest';
import {
  choiceOf,
  chosenByDeck,
  chosenNotes,
  chosenNotesIn,
  isChosen,
  leftOut,
  chosenPart,
  DEFAULT_PRIORITIES,
  newLeftOf,
  PRIORITIES,
  prioritiesOf,
  prioritiesToCopy,
  priorityOf,
} from '../priorities';
import { EMPTY_PLAN } from '../simple';
import type { Priority } from '@qv/schema/user';

/** Only priorities: every region and source. */
const only = (...p: Priority[]) => ({ priorities: new Set(p), regions: null, sources: null });

const plan = {
  ...EMPTY_PLAN,
  assessments: [{ deckId: '4', newPerDay: null, priorities: [3] as (1 | 2 | 3)[] }],
};

describe('priorityOf', () => {
  it('2 and 3 are themselves; anything else, missing or null, is 1', () => {
    expect([2, 3, 1, 7, null, undefined].map((priority) => priorityOf({ priority }))).toEqual([
      2, 3, 1, 1, 1, 1,
    ]);
    expect(priorityOf({})).toBe(1);
  });
});

describe('prioritiesOf and chosenByDeck', () => {
  it('the assessment’s choice, or 1 and 2 when it has none', () => {
    expect(prioritiesOf(plan, '4')).toEqual([3]);
    expect(prioritiesOf(plan, '5')).toEqual(DEFAULT_PRIORITIES);
  });

  it('each deck has its assessment’s; a deck above one, the default', () => {
    const decks = [
      { id: '3', name: 'R::S::C' },
      { id: '4', name: 'R::S::C::A' },
      { id: '41', name: 'R::S::C::A::W::L' },
      { id: '5', name: 'R::S::C::B' },
    ];
    const by = chosenByDeck(decks, plan);
    expect(Object.fromEntries([...by].map(([id, s]) => [id, [...s.priorities]]))).toEqual({
      '3': [1, 2],
      '4': [3],
      '41': [3],
      '5': [1, 2],
    });
  });

  it('an assessment with no card of 1 or 2 studies its 3 when the student has not chosen', () => {
    expect(prioritiesOf(plan, '5', [0, 0, 9])).toEqual(PRIORITIES);
    expect(prioritiesOf(plan, '5', [0, 1, 9])).toEqual(DEFAULT_PRIORITIES);
    expect(prioritiesOf(plan, '5', [0, 0, 0])).toEqual(DEFAULT_PRIORITIES);
    expect(prioritiesOf(plan, '4', [0, 0, 9])).toEqual([3]);
    const chosen = {
      ...EMPTY_PLAN,
      assessments: [{ ...plan.assessments[0]!, deckId: '5', priorities: [1] as (1 | 2 | 3)[] }],
    };
    expect(prioritiesOf(chosen, '5', [0, 0, 9])).toEqual([1]);
  });

  it('the cards of an assessment are those of all its decks: a deck without the split is of 1, if any', () => {
    const decks = [
      { id: '3', name: 'R::S::C', ownByPriority: [0, 0, 2] as [number, number, number] },
      { id: '5', name: 'R::S::C::B', ownByPriority: [0, 0, 0] as [number, number, number] },
      { id: '51', name: 'R::S::C::B::W::L', ownByPriority: [0, 0, 4] as [number, number, number] },
      { id: '52', name: 'R::S::C::B::W::M', ownCards: 0 },
      { id: '8', name: 'R::S::C::F', ownCards: 0 },
      { id: '81', name: 'R::S::C::F::W::L', ownCards: 5 },
      { id: '82', name: 'R::S::C::F::W::M', ownByPriority: [0, 0, 4] as [number, number, number] },
      { id: '6', name: 'R::S::C::D', ownByPriority: [0, 0, 4] as [number, number, number] },
      { id: '61', name: 'R::S::C::D::W::L', ownByPriority: [1, 0, 0] as [number, number, number] },
      { id: '7', name: 'R::S::C::E' },
    ];
    const by = chosenByDeck(decks, EMPTY_PLAN);
    expect(Object.fromEntries([...by].map(([id, s]) => [id, [...s.priorities]]))).toEqual({
      '3': [1, 2],
      '5': [1, 2, 3],
      '51': [1, 2, 3],
      '52': [1, 2, 3],
      '6': [1, 2],
      '61': [1, 2],
      '7': [1, 2],
      '8': [1, 2],
      '81': [1, 2],
      '82': [1, 2],
    });
  });
});

describe('the chosen part of a figure', () => {
  it('sums the chosen priorities', () => {
    expect(chosenPart([5, 3, 2], only(1, 3))).toBe(7);
    expect(chosenPart([5, 3, 2], only())).toBe(0);
  });

  it('a note counts if one of its cards is of a chosen priority', () => {
    // Masks 1 to 7: {1}, {2}, {1,2}, {3}, {1,3}, {2,3}, {1,2,3}.
    const byMask = [1, 2, 4, 8, 16, 32, 64];
    expect(chosenNotes(byMask, only(3))).toBe(8 + 16 + 32 + 64);
    expect(chosenNotes(byMask, only(1, 2))).toBe(1 + 2 + 4 + 16 + 32 + 64);
  });
});

describe('newLeftOf', () => {
  const chosen = only(1, 2);

  it('without the content’s split, everything is of 1', () => {
    expect(newLeftOf({ own: 10, seen: 3, gone: 1 }, chosen)).toBe(6);
    expect(newLeftOf({ own: 10, seen: 3, gone: 1 }, only(3))).toBe(0);
    expect(newLeftOf({ own: 2, seen: 3, gone: 1 }, chosen)).toBe(0);
  });

  it('without the database’s split, what was seen is taken as chosen', () => {
    expect(newLeftOf({ own: 10, ownBy: [4, 3, 3], seen: 2, gone: 1 }, chosen)).toBe(4);
    expect(newLeftOf({ own: 10, ownBy: [1, 0, 9], seen: 2, gone: 1 }, chosen)).toBe(0);
  });

  it('with both, by priority, and what was seen of a priority does not eat another’s', () => {
    const f = {
      own: 10,
      ownBy: [4, 3, 3] as [number, number, number],
      seen: 9,
      seenBy: [6, 1, 2] as [number, number, number],
      gone: 1,
      goneBy: [0, 1, 0] as [number, number, number],
    };
    expect(newLeftOf(f, chosen)).toBe(0 + 1);
    expect(newLeftOf(f, only(3))).toBe(1);
  });
});

describe('the regions and sources of a gymkana', () => {
  const by = (a: number, b: number, c: number) => [a, b, c] as [number, number, number];
  const decks = [
    { id: '4', name: 'R::S::C::A' },
    {
      id: '42',
      name: 'R::S::C::A::Gymkana',
      ownFacets: [
        { region: 'brazo', source: 'Libro', by: by(3, 0, 0) },
        { region: 'mano', source: null, by: by(2, 0, 0) },
      ],
    },
    { id: '5', name: 'R::S::C::B' },
  ];
  const saved = (regions?: string[], sources?: string[]) => ({
    ...EMPTY_PLAN,
    assessments: [
      {
        deckId: '4',
        newPerDay: null,
        ...(regions ? { regions } : {}),
        ...(sources ? { sources } : {}),
      },
    ],
  });

  it('each deck of the assessment has its choice; those that no longer exist are not taken', () => {
    const chosen = chosenByDeck(decks, saved(['mano', 'codo'], ['Libro']));
    expect(chosen.get('42')).toEqual({
      priorities: new Set([1, 2]),
      regions: new Set(['mano']),
      sources: new Set(['Libro']),
    });
    expect(chosen.get('4')).toBe(chosen.get('42'));
    expect(chosen.get('5')).toMatchObject({ regions: null, sources: null });
  });

  it('none saved, or none of them left, is every one', () => {
    expect(choiceOf(saved(), '4', decks)).toMatchObject({ regions: null, sources: null });
    expect(choiceOf(saved(['codo'], ['Otro']), '4', decks)).toMatchObject({
      regions: null,
      sources: null,
    });
  });

  it('a card is chosen when its priority, region and source are; a deck not counted leaves nothing out', () => {
    const chosen = choiceOf(saved(['mano']), '4', decks);
    expect(isChosen(chosen, { region: 'mano', priority: 2 })).toBe(true);
    expect(isChosen(chosen, { region: 'brazo', priority: 1 })).toBe(false);
    expect(isChosen(chosen, { region: 'mano', priority: 3 })).toBe(false);
    expect(isChosen(chosen, { priority: 1 })).toBe(true);
    expect(leftOut(chosen, { region: 'brazo' })).toBe(true);
    expect(leftOut(undefined, { region: 'brazo' })).toBe(false);
  });

  it('the notes and the new cards left are only those of the regions chosen', () => {
    const chosen = {
      priorities: new Set([1, 2] as const),
      regions: new Set(['mano']),
      sources: null,
    };
    const byMask = [5, 1, 0, 4, 0, 0, 0];
    const facets = [
      { region: 'brazo', byMask: [3, 0, 0, 0, 0, 0, 0] },
      { region: 'mano', byMask: [2, 1, 0, 4, 0, 0, 0] },
    ];
    expect(chosenNotesIn(byMask, facets, chosen)).toBe(6 - 3);
    expect(chosenNotesIn(byMask, undefined, chosen)).toBe(6);
    const f = {
      own: 10,
      ownBy: by(6, 1, 3),
      ownFacets: [
        { region: 'brazo', by: by(3, 0, 0) },
        { region: 'mano', by: by(2, 1, 3) },
      ],
      seen: 2,
      seenBy: by(2, 0, 0),
      seenFacets: [{ region: 'brazo', by: by(2, 0, 0) }],
      gone: 0,
      goneBy: by(0, 0, 0),
      goneFacets: [],
    };
    // Of p1 and p2: 3 of mano and 1 without a region; the 2 seen of brazo are not of them.
    expect(newLeftOf(f, chosen)).toBe(4);
    // A users database without the split takes what was seen as chosen.
    expect(newLeftOf({ ...f, seenFacets: undefined }, chosen)).toBe(2);
  });
});

describe('prioritiesToCopy', () => {
  it('copies the region and source of a gymkana’s card when they differ', () => {
    const cards = [
      { noteGuid: 'a', ord: 0, priority: 1, region: 'brazo', source: 'Libro' },
      { noteGuid: 'b', ord: 0, priority: 1, region: 'brazo', source: null },
    ];
    const rows = [
      { noteGuid: 'a', ord: 0, priority: 1, region: 'brazo', source: null },
      { noteGuid: 'b', ord: 0, priority: 1, region: 'brazo', source: null },
    ];
    expect(prioritiesToCopy(cards, rows)).toEqual([
      { noteGuid: 'a', ord: 0, priority: 1, region: 'brazo', source: 'Libro' },
    ]);
  });

  it('the rows whose priority is not their card’s; a row without a card, or the same, stays', () => {
    const cards = [
      { noteGuid: 'a', ord: 0, priority: 2 },
      { noteGuid: 'a', ord: 1, priority: 3 },
      { noteGuid: 'b', ord: 0, priority: null },
      { noteGuid: 'c', ord: 0 },
    ];
    const rows = [
      { noteGuid: 'a', ord: 0, priority: null },
      { noteGuid: 'a', ord: 1, priority: 3 },
      { noteGuid: 'b', ord: 0, priority: 2 },
      { noteGuid: 'c', ord: 0 },
      { noteGuid: 'gone', ord: 0, priority: 1 },
    ];
    expect(prioritiesToCopy(cards, rows)).toEqual([
      { noteGuid: 'a', ord: 0, priority: 2, region: null, source: null },
      { noteGuid: 'b', ord: 0, priority: 1, region: null, source: null },
    ]);
  });
});
