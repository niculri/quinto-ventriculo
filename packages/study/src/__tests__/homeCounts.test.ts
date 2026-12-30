// What the home page says is left in a course without loading its decks: the new cards that are sure, when the count is
// unknown, which due cards make the order matter, the mastery of the course and when the counts change by themselves.
import { dayStartsAt, fillParameters, schedTiming } from '@qv/srs';
import type { HomeDeckCounts } from '@qv/schema/user';
import { describe, expect, it, vi } from 'vitest';
import { decayByDeck, homeCourseCounts, nextChangeAt } from '../homeCounts';
import type { HomeStudyBase } from '../homeCounts';
import { dateOfDay } from '../examDate';
import {
  ASSESSMENT,
  COURSE,
  EXTRAS,
  NOON,
  UNIT1,
  UNIT2,
  ZONE,
  makeData,
  treeDecks,
} from './studyData';

const today = schedTiming(NOON / 1000, ZONE, 4).today;
const dueSecs = dayStartsAt(today, ZONE, 4);

const stats = (id: string, name: string, parentId: string | null, over = {}) => ({
  id,
  name,
  parentId,
  preset: 'Default',
  semester: null,
  courseId: null,
  assessmentId: null,
  noteCount: 0,
  cardCount: 0,
  ...over,
});

const catalog = (
  counts: Record<string, { own?: number; exclusive?: number; closed?: number }> = {},
) =>
  treeDecks().map((d) => {
    const c = counts[d.id];
    return stats(d.id, d.name, d.parentId, {
      ...(c?.own === undefined ? {} : { ownNoteCount: c.own }),
      ...(c?.exclusive === undefined ? {} : { exclusiveNoteCount: c.exclusive }),
      ...(c?.closed === undefined ? {} : { closedNoteCount: c.closed }),
    });
  });

const deckCounts = (deckId: string, over: Partial<HomeDeckCounts> = {}): HomeDeckCounts => ({
  deckId,
  seen: 0,
  hiddenNew: 0,
  touched: 0,
  suspended: 0,
  recall: 0,
  due: [],
  ...over,
});
const homeOf = (...decks: HomeDeckCounts[]) => new Map(decks.map((d) => [d.deckId, d]));

interface BaseOptions {
  own?: Record<string, number>;
  full?: boolean;
  newPerDay?: number | null;
  priorities?: (1 | 2 | 3)[];
  examDate?: string;
  active?: string[];
  presets?: HomeStudyBase['authorPresets'];
  prefs?: object;
  answers?: HomeStudyBase['answers'];
}

function base(o: BaseOptions = {}): HomeStudyBase {
  const own = o.own ?? { [UNIT1]: 30, [UNIT2]: 10 };
  const data = makeData({ active: o.active ?? [UNIT1, UNIT2] });
  const { deck: _deck, rows: _rows, ...rest } = data;
  return {
    ...rest,
    decks: treeDecks(own),
    answers: o.answers ?? [],
    prefs: { ...rest.prefs, fullAnki: o.full ?? false, ...o.prefs },
    authorPresets: o.presets ?? rest.authorPresets,
    plan: {
      ...rest.plan,
      assessments: [
        {
          deckId: ASSESSMENT,
          ...(o.priorities ? { priorities: o.priorities } : {}),
          newPerDay: o.newPerDay === undefined ? 8 : o.newPerDay,
          ...(o.examDate ? { examDate: o.examDate } : {}),
        },
      ],
    },
  };
}

const counts = (b: HomeStudyBase, home = new Map<string, HomeDeckCounts>(), cat = catalog()) =>
  homeCourseCounts(b, COURSE, cat, home, NOON);

/** «Modo avanzado» with a preset that buries siblings: the simple mode buries none. */
const burying: BaseOptions = {
  full: true,
  presets: [
    { name: 'Default', config: { new: { perDay: 9999, bury: true }, rev: { perDay: 9999 } } },
  ],
};

describe('the new cards of a course', () => {
  const sure = catalog({
    [UNIT1]: { closed: 30, exclusive: 30, own: 30 },
    [UNIT2]: { closed: 10, exclusive: 10, own: 10 },
  });

  it('are the assessment’s number a day when every note of the decks is whole and untouched', () => {
    expect(counts(base(), new Map(), sure).counts).toEqual({ new: 8, learning: 0, review: 0 });
  });

  it('are fewer when only a few remain: what was seen or is hidden does not come again', () => {
    const only = base({ active: [UNIT1] });
    const home = homeOf(deckCounts(UNIT1, { seen: 25, hiddenNew: 3 }));
    expect(counts(only, home, sure).counts?.new).toBe(2);
  });

  it('in simple mode nothing is buried, so every new card counts whatever its notes', () => {
    const ambiguous = catalog({ [UNIT1]: { closed: 4, exclusive: 4, own: 10 } });
    const touched = homeOf(deckCounts(UNIT1, { touched: 4 }));
    expect(counts(base()).counts?.new).toBe(8);
    expect(counts(base({ active: [UNIT1] }), touched, ambiguous).counts?.new).toBe(8);
  });

  it('burying, they are unknown when the notes may share decks and the exact number depends on them', () => {
    expect(counts(base(burying)).counts).toBeNull();
  });

  it('burying, they are unknown when a note’s cards in other decks may bury one of the day’s', () => {
    const ambiguous = catalog({ [UNIT1]: { closed: 4, exclusive: 4, own: 10 } });
    expect(counts(base({ active: [UNIT1], ...burying }), new Map(), ambiguous).counts).toBeNull();
  });

  it('a note touched in a deck below counts against the sure notes of a deck above it', () => {
    const cat = catalog({ [UNIT1]: { closed: 6, exclusive: 6, own: 6 } });
    const touched = homeOf(deckCounts(UNIT1, { touched: 4 }));
    expect(counts(base({ active: [UNIT1], ...burying }), touched, cat).counts).toBeNull();
    expect(counts(base({ active: [UNIT1], ...burying }), new Map(), cat).counts?.new).toBe(6);
  });

  it('in advanced mode count only the notes all in the deck as sure: by the author’s order, a note’s card in another deck may come first', () => {
    const split = catalog({ [UNIT1]: { closed: 30, exclusive: 2, own: 30 } });
    expect(counts(base({ active: [UNIT1], ...burying }), new Map(), split).counts).toBeNull();
    expect(counts(base({ active: [UNIT1] }), new Map(), split).counts?.new).toBe(8);
  });

  it('with the exclusive notes only (no closed count), the decks gathered by priority other than «deck» use them', () => {
    const cat = catalog({ [UNIT1]: { exclusive: 30, own: 30 } });
    const priority = {
      authorPresets: [{ name: 'Default', config: { new: { perDay: 9999 }, newGatherPriority: 1 } }],
    };
    const b = { ...base({ active: [UNIT1], full: true, newPerDay: 8 }), ...priority };
    expect(counts(b, new Map(), cat).counts?.new).toBe(8);
  });

  it('burying new siblings, a deck gives one card per note, so three notes are three cards; without it, every card', () => {
    const cat = catalog({ [UNIT1]: { closed: 3, exclusive: 3, own: 3 } });
    const withBury = (bury: boolean) =>
      base({
        active: [UNIT1],
        full: true,
        own: { [UNIT1]: 9 },
        presets: [{ name: 'Default', config: { new: { perDay: 8, bury }, rev: { perDay: 9999 } } }],
      });
    expect(counts(withBury(true), new Map(), cat).counts).toEqual({
      new: 3,
      learning: 0,
      review: 0,
    });
    expect(counts(withBury(false), new Map(), cat).counts?.new).toBe(8);
  });

  it('comes out sure when a date decides how many: the day takes all its cards even from the same note', () => {
    const dated = base({ examDate: dateOfDay(today + 30) });
    expect(counts(dated).counts?.new).toBe(Math.ceil(40 / 27));
  });

  it('never builds more than 20 000 placeholder cards for one deck', () => {
    const huge = base({ own: { [COURSE]: 50_000 } });
    const cat = catalog({ [COURSE]: { closed: 50_000, exclusive: 50_000, own: 50_000 } });
    expect(counts(huge, new Map(), cat).counts?.new).toBe(20_000);
  });

  it('a deck that is not giving new cards (its unit off) adds none', () => {
    const cat = catalog({ [EXTRAS]: { closed: 5, exclusive: 5, own: 5 } });
    expect(counts(base({ active: [] }), new Map(), cat).counts?.new).toBe(0);
  });
});

describe('the new cards of the priorities studied', () => {
  // U1 has 30 one-card notes, ten of each priority.
  const split = (b: HomeStudyBase): HomeStudyBase => ({
    ...b,
    decks: b.decks.map((d) => (d.id === UNIT1 ? { ...d, ownByPriority: [10, 10, 10] } : d)),
  });
  const masks = [10, 10, 0, 10, 0, 0, 0];
  const cat = catalog({ [UNIT1]: { closed: 30, exclusive: 30, own: 30 } }).map((d) =>
    d.id === UNIT1 ? { ...d, closedNotesByMask: masks, exclusiveNotesByMask: masks } : d,
  );
  const of = (o: BaseOptions, home = new Map<string, HomeDeckCounts>()) =>
    counts(split(base({ active: [UNIT1], ...o })), home, cat).counts;

  it('count only the chosen ones: p1 and p2 by default, and what is left of them at the end', () => {
    expect(of({})?.new).toBe(8);
    const seen = (byPriority?: HomeDeckCounts['byPriority']) =>
      homeOf(deckCounts(UNIT1, { seen: 17, touched: 17, ...(byPriority ? { byPriority } : {}) }));
    const by = { seen: [8, 9, 0], hiddenNew: [0, 0, 0], suspended: [0, 0, 0], recall: [0, 0, 0] };
    expect(of({}, seen(by as HomeDeckCounts['byPriority']))?.new).toBe(3);
    expect(of({}, seen())?.new).toBe(3);
  });

  it('only p3 has its ten, but burying, the notes touched of other priorities leave its count unknown', () => {
    expect(of({ priorities: [3] })?.new).toBe(8);
    expect(of({ priorities: [3], ...burying })?.new).toBe(8);
    const byPriority = {
      seen: [8, 9, 0],
      hiddenNew: [0, 0, 0],
      suspended: [0, 0, 0],
      recall: [0, 0, 0],
    };
    const touched = homeOf(
      deckCounts(UNIT1, {
        seen: 17,
        touched: 17,
        byPriority: byPriority as HomeDeckCounts['byPriority'],
      }),
    );
    expect(of({ priorities: [3], ...burying }, touched)).toBeNull();
    expect(of({ priorities: [3] }, touched)?.new).toBe(8);
    // A users database that does not split them takes what was seen as chosen: none left.
    expect(of({ priorities: [3] }, homeOf(deckCounts(UNIT1, { seen: 17, touched: 17 })))?.new).toBe(
      0,
    );
  });

  it('a content without priorities is all of priority 1: with only p3 chosen, no new card comes', () => {
    const plain = catalog({ [UNIT1]: { closed: 30, exclusive: 30, own: 30 } });
    expect(counts(base({ active: [UNIT1], priorities: [3] }), new Map(), plain).counts?.new).toBe(
      0,
    );
    expect(counts(base({ active: [UNIT1], priorities: [1] }), new Map(), plain).counts?.new).toBe(
      8,
    );
  });
});

describe('the new cards of the regions and sources studied', () => {
  // U1 has 30 one-card notes of priority 1 and 2: 10 of brazo, 20 of mano.
  const by = (a: number, b: number, c: number) => [a, b, c] as [number, number, number];
  const mask = (a: number, b: number) => [a, b, 0, 0, 0, 0, 0];
  const split = (b: HomeStudyBase): HomeStudyBase => ({
    ...b,
    decks: b.decks.map((d) =>
      d.id === UNIT1
        ? {
            ...d,
            ownByPriority: by(20, 10, 0),
            ownFacets: [
              { region: 'brazo', source: null, by: by(6, 4, 0) },
              { region: 'mano', source: null, by: by(14, 6, 0) },
            ],
          }
        : d,
    ),
  });
  const facet = (region: string, a: number, b: number) => ({
    region,
    source: null,
    cards: by(a, b, 0),
    exclusiveNotesByMask: mask(a, b),
    closedNotesByMask: mask(a, b),
  });
  const cat = catalog({ [UNIT1]: { closed: 30, exclusive: 30, own: 30 } }).map((d) =>
    d.id === UNIT1
      ? {
          ...d,
          closedNotesByMask: mask(20, 10),
          exclusiveNotesByMask: mask(20, 10),
          facets: [facet('brazo', 6, 4), facet('mano', 14, 6)],
        }
      : d,
  );
  const of = (regions: string[], home = new Map<string, HomeDeckCounts>(), o: BaseOptions = {}) => {
    const b = base({ active: [UNIT1], newPerDay: 50, ...o });
    const plan = {
      ...b.plan,
      assessments: b.plan.assessments.map((a) => ({ ...a, regions })),
    };
    return counts(split({ ...b, plan }), home, cat).counts?.new;
  };
  const zero = by(0, 0, 0);
  const seenBrazo = homeOf(
    deckCounts(UNIT1, {
      seen: 8,
      touched: 8,
      byPriority: { seen: by(8, 0, 0), hiddenNew: zero, suspended: zero, recall: zero },
      byFacet: [
        {
          region: 'brazo',
          source: null,
          seen: by(5, 0, 0),
          hiddenNew: zero,
          suspended: zero,
          recall: zero,
        },
        {
          region: 'mano',
          source: null,
          seen: by(3, 0, 0),
          hiddenNew: zero,
          suspended: zero,
          recall: zero,
        },
      ],
    }),
  );

  it('count only those of the regions chosen, and what is left of them', () => {
    expect(of(['brazo'])).toBe(10);
    expect(of(['mano'], seenBrazo)).toBe(20 - 3);
    expect(of(['brazo'], seenBrazo)).toBe(10 - 5);
  });

  it('burying, the sure notes are those of the regions chosen too', () => {
    expect(of(['brazo'], new Map(), burying)).toBe(10);
  });

  it('a region that no longer exists is not a choice: every one comes', () => {
    expect(of(['codo'])).toBe(30);
  });
});

describe('the cards due today', () => {
  const sure = catalog({ [UNIT1]: { closed: 30, exclusive: 30, own: 30 } });
  const due = (noteGuid: string, ord: number, queue: 'l' | 'd' | 'r', at = dueSecs) => ({
    noteGuid,
    ord,
    queue,
    due: at,
  });
  const advanced = (reviewsPerDay: number, extra: BaseOptions = {}) =>
    base({
      active: [UNIT1],
      full: true,
      presets: [
        { name: 'Default', config: { new: { perDay: 0 }, rev: { perDay: reviewsPerDay } } },
      ],
      ...extra,
    });

  it('count as reviews, as learning and as interday learning, each in its queue', () => {
    const home = homeOf(
      deckCounts(UNIT1, {
        due: [
          due('a', 0, 'r'),
          due('b', 0, 'r'),
          due('c', 0, 'l', NOON / 1000 - 60),
          due('d', 0, 'd'),
        ],
      }),
    );
    const out = counts(base({ active: [UNIT1] }), home, sure).counts!;
    expect(out).toMatchObject({ review: 2, learning: 2 });
  });

  it('a learning card due when the next day starts still buries its sibling’s new card, but one a second later does not', () => {
    const nextDayAt = schedTiming(NOON / 1000, ZONE, 4).nextDayAt;
    const cat = catalog({ [UNIT1]: { closed: 1, exclusive: 1, own: 1 } });
    const course = base({ active: [UNIT1], own: { [UNIT1]: 2 }, ...burying });
    const learningAt = (at: number) =>
      homeOf(deckCounts(UNIT1, { seen: 1, touched: 1, due: [due('n', 0, 'l', at)] }));
    expect(counts(course, learningAt(nextDayAt), cat).counts).toEqual({
      new: 0,
      learning: 0,
      review: 0,
    });
    expect(counts(course, learningAt(nextDayAt + 1), cat).counts).toBeNull();
  });

  it('a learning step later than the learn-ahead window is not counted yet', () => {
    const home = homeOf(deckCounts(UNIT1, { due: [due('c', 0, 'l', NOON / 1000 + 3 * 3600)] }));
    expect(counts(base({ active: [UNIT1] }), home, sure).counts?.learning).toBe(0);
  });

  it('a review limit that the due cards would exceed makes the order matter, so the count is unknown', () => {
    const home = homeOf(
      deckCounts(UNIT1, { due: [due('a', 0, 'r'), due('b', 0, 'r'), due('c', 0, 'r')] }),
    );
    expect(counts(advanced(2), home, sure).counts).toBeNull();
    expect(counts(advanced(3), home, sure).counts?.review).toBe(3);
  });

  it('the reviews answered today use up the limit, the new cards do not', () => {
    const home = homeOf(deckCounts(UNIT1, { due: [due('a', 0, 'r'), due('b', 0, 'r')] }));
    const answered = (queueBefore: 'new' | 'review') => ({
      answers: [{ deckId: UNIT1, queueBefore }],
    });
    expect(counts(advanced(2, answered('review')), home, sure).counts).toBeNull();
    expect(counts(advanced(2, answered('new')), home, sure).counts?.review).toBe(2);
  });

  it('with a limit of zero left, the limit is reached by any due card', () => {
    const home = homeOf(deckCounts(UNIT1, { due: [due('a', 0, 'r')] }));
    expect(counts(advanced(0), home, sure).counts).toBeNull();
  });

  it('the limit of a deck above counts only when the student applies the limits from above', () => {
    const parentLimit = [
      { name: 'Default', config: { new: { perDay: 0 }, rev: { perDay: 9999 } } },
      { name: 'Tight', config: { new: { perDay: 0 }, rev: { perDay: 1 } } },
    ];
    const b = (applyAllParentLimits: boolean) => {
      const out = base({
        active: [UNIT1],
        full: true,
        presets: parentLimit,
        prefs: { applyAllParentLimits },
      });
      return {
        ...out,
        decks: out.decks.map((d) => (d.id === COURSE ? { ...d, authorPreset: 'Tight' } : d)),
      };
    };
    const home = homeOf(deckCounts(UNIT1, { due: [due('a', 0, 'r'), due('b', 0, 'r')] }));
    expect(homeCourseCounts(b(false), ASSESSMENT, catalog(), home, NOON).counts?.review).toBe(2);
    expect(homeCourseCounts(b(true), ASSESSMENT, catalog(), home, NOON).counts).toBeNull();
  });

  it('two cards of one note due in the same queue, in decks whose presets bury differently, make the order matter', () => {
    const mixed = [
      { name: 'Default', config: { new: { perDay: 0 }, rev: { perDay: 9999, bury: true } } },
      { name: 'Loose', config: { new: { perDay: 0 }, rev: { perDay: 9999, bury: false } } },
    ];
    const b = base({ active: [UNIT1, UNIT2], full: true, presets: mixed });
    const loose = {
      ...b,
      decks: b.decks.map((d) => (d.id === UNIT2 ? { ...d, authorPreset: 'Loose' } : d)),
    };
    const split = homeOf(
      deckCounts(UNIT1, { due: [due('x', 0, 'r')] }),
      deckCounts(UNIT2, { due: [due('x', 1, 'r')] }),
    );
    expect(counts(loose, split, sure).counts).toBeNull();
    const alike = homeOf(deckCounts(UNIT1, { due: [due('x', 0, 'r'), due('y', 0, 'r')] }));
    expect(counts(loose, alike, sure).counts?.review).toBe(2);
  });

  it('interday learning is judged by its own bury option, apart from reviews’', () => {
    const mixed = [
      {
        name: 'Default',
        config: { new: { perDay: 0 }, rev: { perDay: 9999 }, buryInterdayLearning: true },
      },
      {
        name: 'Loose',
        config: { new: { perDay: 0 }, rev: { perDay: 9999 }, buryInterdayLearning: false },
      },
    ];
    const b = base({ active: [UNIT1, UNIT2], full: true, presets: mixed });
    const loose = {
      ...b,
      decks: b.decks.map((d) => (d.id === UNIT2 ? { ...d, authorPreset: 'Loose' } : d)),
    };
    const split = homeOf(
      deckCounts(UNIT1, { due: [due('x', 0, 'd')] }),
      deckCounts(UNIT2, { due: [due('x', 1, 'd')] }),
    );
    expect(counts(loose, split, sure).counts).toBeNull();
  });

  it('a note only buries what its due cards’ presets say: a due card of a preset that does not bury leaves the others’ new cards', () => {
    const mixed = [
      { name: 'Default', config: { new: { perDay: 8, bury: true }, rev: { perDay: 9999 } } },
      { name: 'Loose', config: { new: { perDay: 8, bury: false }, rev: { perDay: 9999 } } },
    ];
    const b = base({ own: { [UNIT1]: 8 }, active: [UNIT1, UNIT2], full: true, presets: mixed });
    const loose = {
      ...b,
      decks: b.decks.map((d) => (d.id === UNIT2 ? { ...d, authorPreset: 'Loose' } : d)),
    };
    const cat = catalog({ [UNIT1]: { closed: 8, exclusive: 8, own: 8 } });
    const home = homeOf(
      deckCounts(UNIT1, { due: [due('x', 1, 'r', dueSecs + 86_400)] }),
      deckCounts(UNIT2, { due: [due('x', 0, 'r')] }),
    );
    expect(counts(loose, home, cat).counts).toMatchObject({ new: 8, review: 1 });
  });

  it('a card of a note in a bury-new preset takes that note’s new cards out of the count', () => {
    const cat = catalog({ [UNIT1]: { closed: 5, exclusive: 5, own: 10 } });
    const home = homeOf(deckCounts(UNIT1, { due: [due('x', 0, 'r')] }));
    expect(counts(base({ active: [UNIT1], ...burying }), home, cat).counts).toBeNull();
    expect(counts(base({ active: [UNIT1] }), home, cat).counts).toMatchObject({
      new: 8,
      review: 1,
    });
  });
});

describe('the mastery of a course', () => {
  it('is the recall of its decks over the cards seen', () => {
    const home = homeOf(
      deckCounts(UNIT1, { seen: 20, recall: 15 }),
      deckCounts(UNIT2, { seen: 10, recall: 5 }),
    );
    expect(counts(base(), home).mastery).toBeCloseTo(20 / 30, 10);
  });

  it('does not count the seen cards that are suspended: all suspended but the new ones of deck_progress()', () => {
    const home = homeOf(
      deckCounts(UNIT1, { seen: 20, recall: 15, suspended: 10 }),
      deckCounts(UNIT2, { seen: 4, recall: 3, suspended: 2 }),
    );
    const progress = [UNIT1, UNIT2].map((deckId) => ({
      deckId,
      seen: 0,
      newSuspended: 6,
      overdue: 0,
      newToday: 0,
      newYesterday: 0,
    }));
    expect(counts({ ...base(), progress }, home).mastery).toBeCloseTo(18 / 20, 10);
  });

  it('counts only the priorities studied: of 20 seen, 5 are p3 and 3 of the p2 suspended (one new)', () => {
    const home = homeOf(
      deckCounts(UNIT1, {
        seen: 20,
        recall: 15,
        suspended: 3,
        byPriority: {
          seen: [12, 3, 5],
          hiddenNew: [0, 1, 0],
          suspended: [0, 3, 0],
          recall: [9, 2, 4],
        },
      }),
    );
    const progress = [
      {
        deckId: UNIT1,
        seen: 20,
        newSuspended: 1,
        overdue: 0,
        newToday: 0,
        newYesterday: 0,
        seenByPriority: [12, 3, 5] as [number, number, number],
        newSuspendedByPriority: [0, 1, 0] as [number, number, number],
      },
    ];
    expect(counts({ ...base(), progress }, home).mastery).toBeCloseTo(11 / 13, 10);
    const all = base({ priorities: [1, 2, 3] });
    expect(counts({ ...all, progress }, home).mastery).toBeCloseTo(15 / 18, 10);
    expect(counts({ ...base({ priorities: [3] }), progress }, home).mastery).toBeCloseTo(4 / 5, 10);
  });

  it('counts only the regions studied: of 10 seen, 4 are of brazo', () => {
    const by = (a: number, b: number, c: number) => [a, b, c] as [number, number, number];
    const zero = by(0, 0, 0);
    const home = homeOf(
      deckCounts(UNIT1, {
        seen: 10,
        recall: 8,
        suspended: 1,
        byPriority: {
          seen: by(10, 0, 0),
          hiddenNew: zero,
          suspended: by(1, 0, 0),
          recall: by(8, 0, 0),
        },
        byFacet: [
          {
            region: 'brazo',
            source: null,
            seen: by(4, 0, 0),
            hiddenNew: zero,
            suspended: by(1, 0, 0),
            recall: by(2, 0, 0),
          },
        ],
      }),
    );
    const progress = [
      {
        deckId: UNIT1,
        seen: 10,
        newSuspended: 1,
        overdue: 0,
        newToday: 0,
        newYesterday: 0,
        seenByPriority: by(10, 0, 0),
        newSuspendedByPriority: by(1, 0, 0),
        byFacet: [{ region: 'brazo', source: null, seen: by(4, 0, 0), newSuspended: by(1, 0, 0) }],
      },
    ];
    const b = base();
    const decks = b.decks.map((d) =>
      d.id === UNIT1
        ? {
            ...d,
            ownFacets: [
              { region: 'brazo', source: null, by: by(5, 0, 0) },
              { region: 'mano', source: null, by: by(5, 0, 0) },
            ],
          }
        : d,
    );
    const plan = {
      ...b.plan,
      assessments: b.plan.assessments.map((a) => ({ ...a, regions: ['mano'] })),
    };
    expect(counts({ ...b, decks, plan, progress }, home).mastery).toBeCloseTo(6 / 6, 10);
    expect(counts({ ...b, decks, progress }, home).mastery).toBeCloseTo(8 / 10, 10);
  });

  it('a users database that does not split by priority counts all that was seen', () => {
    const home = homeOf(deckCounts(UNIT1, { seen: 20, recall: 15 }));
    expect(counts(base({ priorities: [3] }), home).mastery).toBeCloseTo(15 / 20, 10);
  });

  it('is null while nothing was seen', () => {
    expect(counts(base({ own: {} })).mastery).toBeNull();
    expect(
      counts(base(), homeOf(deckCounts(UNIT1, { suspended: 3, hiddenNew: 3 }))).mastery,
    ).toBeNull();
  });
});

describe('decayByDeck', () => {
  it('gives the decay of the FSRS parameters each deck’s preset uses', () => {
    const custom = Array.from({ length: 21 }, (_, i) => (i === 20 ? 0.77 : 1));
    const b = base({
      presets: [{ name: 'Default', config: { fsrsParams6: custom } }],
    });
    const out = decayByDeck(b, [UNIT1, UNIT2], NOON);
    expect(out).toEqual({ [UNIT1]: 0.77, [UNIT2]: 0.77 });
  });

  it('is the default decay when the preset has no parameters', () => {
    expect(decayByDeck(base(), [UNIT1], NOON)).toEqual({ [UNIT1]: fillParameters([])[20] });
  });

  it('leaves out the decks it does not know, and an empty list gives nothing', () => {
    expect(Object.keys(decayByDeck(base(), ['nope', UNIT1], NOON))).toEqual([UNIT1]);
    expect(decayByDeck(base(), [], NOON)).toEqual({});
  });
});

describe('nextChangeAt', () => {
  const step = (minutes: number, queue: 'l' | 'd' | 'r' = 'l') => ({
    noteGuid: `n${minutes}${queue}`,
    ord: 0,
    queue,
    due: NOON / 1000 + minutes * 60,
  });

  it('is the moment the first learning step of today enters the learn-ahead window', () => {
    const home = homeOf(
      deckCounts(UNIT1, { due: [step(90), step(50)] }),
      deckCounts(UNIT2, { due: [step(70)] }),
    );
    expect(nextChangeAt(home, 20, NOON)).toBe(NOON + 30 * 60_000);
  });

  it('skips steps already inside the window or at its edge, and cards that are not steps of today', () => {
    const home = homeOf(
      deckCounts(UNIT1, { due: [step(10), step(20), step(45, 'd'), step(60, 'r')] }),
    );
    expect(nextChangeAt(home, 20, NOON)).toBeNull();
  });

  it('is null with nothing at all', () => {
    expect(nextChangeAt(new Map(), 20, NOON)).toBeNull();
  });

  it('without a time given it uses the clock', () => {
    const home = homeOf(deckCounts(UNIT1, { due: [step(90)] }));
    vi.useFakeTimers();
    vi.setSystemTime(NOON);
    try {
      expect(nextChangeAt(home, 20)).toBe(NOON + 70 * 60_000);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('what the home page has not been told', () => {
  it('a course that is not in the tree cannot be counted', () => {
    expect(() => homeCourseCounts(base(), 'ghost', catalog(), new Map(), NOON)).toThrow(
      'Mazo ghost no encontrado',
    );
  });

  it('a deck without its own count of cards gives no new ones, and with nothing seen there is no mastery', () => {
    const b = base({ own: {} });
    const home = homeOf(deckCounts(UNIT1, { recall: 9 }));
    expect(counts(b, home).counts).toEqual({ new: 0, learning: 0, review: 0 });
    expect(counts(b, home).mastery).toBeNull();
    const noCount = { ...base(), decks: base().decks.map(({ ownCards: _own, ...d }) => d) };
    expect(counts(noCount).mastery).toBeNull();
  });

  it('a card due after today is not counted today, whether it is a review or a day-learning card', () => {
    const tomorrow = dueSecs + 86_400;
    const home = homeOf(
      deckCounts(UNIT1, {
        due: [
          { noteGuid: 'r', ord: 0, queue: 'r', due: tomorrow },
          { noteGuid: 'd', ord: 0, queue: 'd', due: tomorrow },
          { noteGuid: 'ok', ord: 0, queue: 'r', due: dueSecs },
        ],
      }),
    );
    const sure = catalog({ [UNIT1]: { closed: 30, exclusive: 30, own: 30 } });
    expect(counts(base({ active: [UNIT1] }), home, sure).counts).toMatchObject({
      review: 1,
      learning: 0,
    });
  });

  it('a deck whose assessment is missing from the tree studies the default priorities', () => {
    const b = base({ priorities: [3] });
    const noAssessment = { ...b, decks: b.decks.filter((d) => d.id !== ASSESSMENT) };
    const home = homeOf(
      deckCounts(UNIT1, {
        seen: 20,
        recall: 15,
        byPriority: {
          seen: [10, 5, 5],
          hiddenNew: [0, 0, 0],
          suspended: [0, 0, 0],
          recall: [8, 4, 3],
        },
      }),
    );
    expect(homeCourseCounts(noAssessment, COURSE, catalog(), home, NOON).mastery).toBeCloseTo(
      12 / 15,
      10,
    );
  });
});
