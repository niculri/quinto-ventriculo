// Tests the assessment mode: what the scheduler gets with a date, the screen at the end of the day, a simulated
// student over the days, mastery and the final review.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  answerCard,
  configFromAnki,
  dayStartsAt,
  newCard,
  schedTiming,
  schedulingStates,
} from '@qv/srs';
import type { CardRecord, Rating } from '@qv/srs';
import type { CardSummary, DeckDetail } from '@qv/schema';
import {
  answerRound,
  assessmentView,
  blankRow,
  cardKey,
  configsFor,
  dateOfDay,
  dayOfDate,
  deckCounts,
  DEFAULT_NEW_PER_DAY,
  EMPTY_PLAN,
  isHard,
  masteryByDeck,
  masteryPercent,
  prioritiesToCopy,
  priorityOf,
  revealCard,
  REVIEW_AT_DAY,
  reviewPools,
  startRound,
  timingFor,
  treeDecks,
} from '@qv/study';
import type { StudyData, StudyPlan } from '@qv/study';
import { defaultPreferences, localStudyRepository } from '../../progress/api/repository';
import type {
  CardRef,
  DeckProgress,
  StoredCard,
  StudyRepository,
} from '../../progress/api/repository';
import { StudyDriver } from '../../../test/StudyDriver';

const NOW = Date.parse('2026-11-01T15:00:00Z');
const DAY = 86_400_000;
const PREFS = { ...defaultPreferences('America/Santiago'), welcomeSeen: true };
const TODAY = timingFor(PREFS, NOW).today;

const COURSE = '3';
const ASSESSMENT = '4';
const L1 = '51';
const L1_EXTRAS = '61';
const L2 = '52';
const OTHER = '9';
const OTHER_L = '91';

const SIZES: Record<string, number> = { [L1]: 30, [L1_EXTRAS]: 6, [L2]: 20, [OTHER_L]: 10 };

function tree() {
  const deck = (id: string, name: string, parentId: string | null, preset = 'Default') => ({
    id,
    name,
    parentId,
    preset,
    courseId: 'c',
    assessmentId: null,
    semester: 1,
    noteCount: 0,
    cardCount: 0,
    priorityCards: [0, 0, 0] as [number, number, number],
  });
  const list = [
    deck('1', 'R', null),
    deck('2', 'R::S', '1'),
    deck(COURSE, 'R::S::C', '2'),
    deck(ASSESSMENT, 'R::S::C::A', COURSE),
    deck(L1, 'R::S::C::A::L1', ASSESSMENT),
    deck(L1_EXTRAS, 'R::S::C::A::L1::Extras', L1, 'Extras'),
    deck(L2, 'R::S::C::A::L2', ASSESSMENT),
    deck(OTHER, 'R::S::C::B', COURSE),
    deck(OTHER_L, 'R::S::C::B::L', OTHER),
  ];
  for (const d of list) {
    const inside = list.filter((x) => x.name === d.name || x.name.startsWith(`${d.name}::`));
    const count = (of: typeof inside) => of.reduce((t, x) => t + (SIZES[x.id] ?? 0), 0);
    d.cardCount = count(inside);
    const extras = count(inside.filter((x) => x.id === L1_EXTRAS));
    d.priorityCards = [d.cardCount - extras, 0, extras];
  }
  return list;
}

// What an Extras deck had is now priority 3, which the student does not study by default.
const card = (deckId: string, i: number): CardSummary => ({
  noteGuid: `${deckId}-${String(i).padStart(2, '0')}`,
  ord: 0,
  deckId,
  code: null,
  version: null,
  kind: 'basic',
  text: '',
  priority: deckId === L1_EXTRAS ? 3 : 1,
});

const allCards = () =>
  Object.entries(SIZES).flatMap(([deckId, n]) =>
    Array.from({ length: n }, (_, i) => card(deckId, i)),
  );

const inDays = (n: number) => dateOfDay(TODAY + n);

function progressOf(rows: StoredCard[], newToday: Record<string, number> = {}): DeckProgress[] {
  const ids = new Set([...rows.map((r) => r.deckId), ...Object.keys(newToday)]);
  return [...ids].map((deckId) => {
    const own = rows.filter((r) => r.deckId === deckId);
    return {
      deckId,
      seen: own.filter((r) => r.phase !== 'new').length,
      newSuspended: own.filter((r) => r.phase === 'new' && r.suspended).length,
      overdue: own.filter(
        (r) =>
          r.phase !== 'new' &&
          r.interday &&
          !r.suspended &&
          r.due !== null &&
          dayOfDate(r.due.slice(0, 10)) < TODAY,
      ).length,
      newToday: newToday[deckId] ?? 0,
      newYesterday: 0,
    };
  });
}

function study(
  plan: Partial<StudyPlan>,
  rows: StoredCard[] = [],
  over: Partial<StudyData> = {},
  root = COURSE,
): StudyData {
  const decks = treeDecks(tree());
  const inside = decks.filter(
    (d) => d.id === root || d.name.startsWith(`${decks.find((x) => x.id === root)!.name}::`),
  );
  const ids = new Set(inside.map((d) => d.id));
  const deck: DeckDetail = {
    id: root,
    name: 'x',
    fullName: decks.find((d) => d.id === root)!.name,
    description: '',
    courseId: 'c',
    assessmentId: null,
    preset: 'Default',
    noteCount: 0,
    cardCount: 0,
    subdecks: inside
      .filter((d) => d.id !== root)
      .map((d) => ({
        id: d.id,
        name: d.name,
        parentId: d.parentId,
        preset: d.authorPreset,
        cardCount: 0,
      })),
    cards: allCards().filter((c) => ids.has(c.deckId)),
    presets: [],
  };
  return {
    deck,
    decks,
    authorPresets: [
      { name: 'Default', config: { new: { perDay: 20, bury: true }, rev: { perDay: 200 } } },
      { name: 'Extras', config: { new: { perDay: 0 }, rev: { perDay: 200 } } },
    ],
    rows: new Map(rows.map((r) => [cardKey(r), r])),
    answers: [],
    prefs: PREFS,
    presets: [],
    settings: [],
    plan: { ...EMPTY_PLAN, ...plan },
    progress: progressOf(rows),
    ...over,
  };
}

const dated = (days: number, over: object = {}) => ({
  deckId: ASSESSMENT,
  newPerDay: 15,
  examDate: inDays(days),
  ...over,
});
const on = (...ids: string[]) => ids.map((deckId) => ({ deckId, active: true }));

function noSaving(): StudyRepository {
  return {
    ...localStudyRepository(null),
    recordReview: async () => ({ updatedAt: 'saved' }),
    bury: async () => {},
    suspend: async () => {},
    setFlag: async () => {},
    cards: async () => [],
  };
}

const review = (c: CardRef, over: Partial<StoredCard> = {}): StoredCard => ({
  ...blankRow(c),
  phase: 'review',
  interday: true,
  due: new Date(NOW + 5 * DAY).toISOString(),
  interval: 10,
  stability: 10,
  difficulty: 5,
  reps: 3,
  lastReview: new Date(NOW - 5 * DAY).toISOString(),
  updatedAt: new Date(NOW - 5 * DAY).toISOString(),
  ...over,
});

beforeEach(() => {
  vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
});
afterEach(() => {
  vi.useRealTimers();
});

describe('what the scheduler gets with a date', () => {
  const plan = { activations: on(L1), assessments: [dated(12)] };

  it('the computed number, in every deck of the assessment', () => {
    const configs = configsFor(study(plan));
    expect(configs.get(ASSESSMENT)!.newPerDay).toBe(4);
    expect(configs.get(L1)!.newPerDay).toBe(4);
    expect(configs.get(L1_EXTRAS)!.newPerDay).toBe(4);
    expect(configs.get(OTHER)!.newPerDay).toBe(20);
  });

  it('counts the whole assessment even if the session opens on a lecture', () => {
    const data = study(plan, [], {}, L1);
    expect(deckCounts(data).get(L1)!.new).toBe(4);
    expect(configsFor(data).get(L1)!.newPerDay).toBe(4);
  });

  it('«N para hoy» is what comes out when studying', () => {
    const data = study(plan);
    const said = deckCounts(data).get(ASSESSMENT)!;
    expect(said.new).toBe(4);
    const session = new StudyDriver(study(plan, [], {}, ASSESSMENT), ASSESSMENT, noSaving());
    session.showNext();
    const first = new Set<string>();
    for (let i = 0; i < 100 && session.shown; i++) {
      first.add(cardKey(session.shown.entry));
      session.reveal();
      session.answer(3);
    }
    expect(session.shown).toBeNull();
    expect(first.size).toBe(said.new);
  });

  it.each([
    ['the course', COURSE],
    ['the assessment', ASSESSMENT],
    ['a lecture', L1],
  ])('from %s, «N para hoy» is what comes out, with notes of several cards too', (_, root) => {
    const many = { activations: on(L1, L2), assessments: [dated(30)] };
    const withNotes = () => {
      const data = study(many, [], {}, root);
      let i = 0;
      data.deck.cards = data.deck.cards.map((c) => {
        if (c.deckId !== L1) return c;
        const at = i++;
        return at < 6
          ? c
          : { ...c, noteGuid: `big-${Math.floor((at - 6) / 8)}`, ord: (at - 6) % 8 };
      });
      return data;
    };
    const said = deckCounts(withNotes()).get(root)!;
    const session = new StudyDriver(withNotes(), root, noSaving());
    session.showNext();
    const out = new Set<string>();
    for (let i = 0; i < 100 && session.shown; i++) {
      if (session.shown.entry.kind === 'new') out.add(cardKey(session.shown.entry));
      session.reveal();
      session.answer(3);
    }
    expect(session.shown).toBeNull();
    expect(out.size).toBe(said.new);
    expect(said.new).toBe(2);
  });

  it('does not change during the day, and what was studied counts', () => {
    const answered = [0, 1, 2].map((i) => ({
      ...review(card(L1, i)),
      phase: 'learning' as const,
      interday: false,
    }));
    const data = study(plan, answered, {
      answers: answered.map((r) => ({ deckId: r.deckId, queueBefore: 'new' as const })),
      progress: progressOf(answered, { [L1]: 3 }),
    });
    expect(configsFor(data).get(L1)!.newPerDay).toBe(4);
    expect(deckCounts(data).get(ASSESSMENT)!.new).toBe(1);
  });

  it('in a session, with something skipped or hidden on the way, the number is the same', () => {
    const session = new StudyDriver(study(plan, [], {}, ASSESSMENT), ASSESSMENT, noSaving());
    session.showNext();
    session.reveal();
    session.answer(3);
    expect(session.counts().new).toBe(3);
    session.hide('suspend_card');
    expect(session.counts().new).toBe(3);
  });

  it('turning on a lecture recalculates it', () => {
    const more = { ...plan, activations: on(L1, L2) };
    expect(configsFor(study(more)).get(L1)!.newPerDay).toBe(6);
  });

  it('priority 3 counts only if it is chosen', () => {
    const extras = { activations: on(L1), assessments: [dated(12, { priorities: [1, 3] })] };
    expect(configsFor(study(extras)).get(L1)!.newPerDay).toBe(4);
    expect(deckCounts(study(extras)).get(L1_EXTRAS)).toBeDefined();
    const big = { activations: on(L1), assessments: [dated(4, { priorities: [1, 2, 3] })] };
    expect(configsFor(study(big)).get(L1_EXTRAS)!.newPerDay).toBe(36);
    expect(configsFor(study({ ...big, assessments: [dated(4)] })).get(L1)!.newPerDay).toBe(30);
  });

  it('the days of the final review give no new cards, but what is due still comes out', () => {
    const rows = [review(card(L1, 0), { due: new Date(NOW - 2 * DAY).toISOString() })];
    const data = study({ activations: on(L1), assessments: [dated(2)] }, rows);
    expect(deckCounts(data).get(ASSESSMENT)).toMatchObject({ new: 0, review: 1 });
  });

  it('a date that passed goes back to the student’s number', () => {
    const data = study({ activations: on(L1), assessments: [dated(-1)] });
    expect(configsFor(data).get(L1)!.newPerDay).toBe(15);
    expect(deckCounts(data).get(ASSESSMENT)!.new).toBe(15);
  });

  it('without a date, as it was', () => {
    const data = study({
      activations: on(L1),
      assessments: [{ deckId: ASSESSMENT, newPerDay: 7 }],
    });
    expect(configsFor(data).get(L1)!.newPerDay).toBe(7);
  });

  it('«Modo avanzado»: a date decides there too, and without one the presets do', () => {
    const full = { prefs: { ...PREFS, fullAnki: true } };
    const dated = configsFor(study(plan, [], full));
    const simple = configsFor(study(plan));
    expect(dated.get(L1)!.newPerDay).toBe(simple.get(L1)!.newPerDay);
    expect(dated.get(L1)!.fillNewWithSiblings).toBe(true);
    const without = configsFor(study({ activations: on(L1) }, [], full));
    expect(without.get(L1)!.newPerDay).toBe(20);
    expect(without.get(L1_EXTRAS)!.newPerDay).toBe(20);
    expect(without.get(L1)!.fillNewWithSiblings).toBe(false);
  });

  it('a new day with the session open: it is computed again, from what is left', () => {
    const session = new StudyDriver(study(plan, [], {}, ASSESSMENT), ASSESSMENT, noSaving());
    session.showNext();
    for (let i = 0; i < 4; i++) {
      session.reveal();
      session.answer(3);
    }
    vi.setSystemTime(NOW + DAY);
    session.showNext();
    const counts = session.counts();
    expect(counts.new).toBe(4);
  });
});

describe('the screen at the end of the day', () => {
  const plan = { activations: on(L1), assessments: [dated(12)] };

  const finish = (data: StudyData, root: string) => {
    const session = new StudyDriver(data, root, noSaving());
    session.showNext();
    for (let i = 0; i < 200 && session.shown; i++) {
      session.reveal();
      session.answer(3);
    }
    return session;
  };

  it('says the number is computed, and there is a review to do', () => {
    const session = finish(study(plan, [], {}, L1), L1);
    expect(session.congrats().exam).toMatchObject({ computed: true, catchUp: null, roseTo: null });
    expect(session.hasSeen(ASSESSMENT)).toBe(true);
    expect(session.hasSeen(OTHER)).toBe(false);
  });

  it('the days of the final review', () => {
    const session = finish(study({ activations: on(L1), assessments: [dated(1)] }, [], {}, L1), L1);
    expect(session.congrats()).toMatchObject({
      newLimitReached: true,
      exam: { finalReview: true, computed: false },
    });
  });

  it('a backlog in another lecture is still there; the one of this session, no', () => {
    const late = (deckId: string, i: number) =>
      review(card(deckId, i), {
        due: new Date(NOW - 3 * DAY).toISOString(),
        lastReview: new Date(NOW - 9 * DAY).toISOString(),
      });
    const rows = [
      ...Array.from({ length: 20 }, (_, i) => late(L1, i)),
      ...Array.from({ length: 20 }, (_, i) => late(L2, i)),
    ];
    const session = finish(study(plan, rows, {}, L1), L1);
    expect(session.congrats().exam!.catchUp).toBeNull();

    const progress = progressOf(rows).map((p) => (p.deckId === L2 ? { ...p, overdue: 300 } : p));
    const behind = finish(study(plan, rows, { progress }, L1), L1);
    expect(behind.congrats().exam!.catchUp).toEqual({ overdue: 300, perDay: 60, days: 5 });
  });

  it('whoever left new cards undone is told the new number', () => {
    const data = study(
      {
        activations: on(L1),
        assessments: [dated(12, { examDateSetAt: new Date(NOW - 9 * DAY).toISOString() })],
      },
      [],
      {},
      L1,
    );
    expect(finish(data, L1).congrats().exam!.roseTo).toBe(4);
  });

  it('the last day with new cards does not promise more for tomorrow', () => {
    const last = study({ activations: on(L1), assessments: [dated(4)] }, [], {}, L1);
    expect(finish(last, L1).congrats().exam).toMatchObject({ computed: true, lastNewDay: true });
    const before = study({ activations: on(L1), assessments: [dated(5)] }, [], {}, L1);
    expect(finish(before, L1).congrats().exam).toMatchObject({ computed: true, lastNewDay: false });
  });

  it('above an assessment, nothing to say about one of them', () => {
    expect(finish(study(plan), COURSE).congrats().exam).toBeNull();
  });
});

describe('a student who answers everything, day after day, with the real scheduler', () => {
  // 6 notes of a card and 3 of eight: with burying alone a note gives about one card every 2 days, and they would not fit.
  for (const finalReviewDays of [1, 3, 7]) {
    it(`sees everything before the ${finalReviewDays} days left for reviewing, and «N para hoy» is what comes out`, async () => {
      const remap = (c: CardSummary, i: number) =>
        i < 6 ? c : { ...c, noteGuid: `big-${Math.floor((i - 6) / 8)}`, ord: (i - 6) % 8 };
      const plan = {
        activations: on(L1),
        assessments: [dated(14, { finalReviewDays, examDateSetAt: new Date(NOW).toISOString() })],
      };
      const repository = localStudyRepository(null, PREFS);
      for (let day = 0; day <= 14; day++) {
        let now = NOW + day * DAY;
        vi.setSystemTime(now);
        const today = timingFor(PREFS, now).today;
        const dayStart = new Date(dayStartsAt(today, PREFS.timeZone, PREFS.dayStartsAt) * 1000);
        const progress = await repository.deckProgress(dayStart);
        const data = study(plan, await repository.cards([L1, L1_EXTRAS, L2]), { progress });
        data.deck.cards = data.deck.cards
          .filter((c) => c.deckId === L1)
          .map(remap)
          .concat(data.deck.cards.filter((c) => c.deckId !== L1));
        const session = new StudyDriver(data, ASSESSMENT, repository);
        session.showNext();
        const said = session.counts().new;
        const view = assessmentView({
          decks: data.decks,
          plan: data.plan,
          progress,
          assessmentId: ASSESSMENT,
          today,
          prefs: PREFS,
        });
        expect(view.rose, `day ${day}`).toBe(false);
        expect(said, `day ${day}`).toBe(view.pace.kind === 'computed' ? view.pace.newPerDay : 0);
        if (view.pace.kind === 'computed') expect(said).toBeGreaterThan(0);
        let shown = 0;
        for (let i = 0; i < 400 && session.shown; i++) {
          if (session.shown.entry.kind === 'new') shown++;
          session.reveal();
          session.answer(3);
          now += 8000;
          vi.setSystemTime(now);
        }
        await session.saved();
        expect(shown, `day ${day}`).toBe(said);
        const seen = (await repository.cards([L1])).filter((r) => r.phase !== 'new').length;
        if (day === 14 - finalReviewDays - 1) expect(seen).toBe(30);
      }
    });
  }

  // L1 split in thirds of priority 1, 2 and 3, and its Extras of 3. The rows get their card's priority as the study page
  // copies it (useCopyPriorities): the pace counts what was seen by the row's.
  const PRIORITY_OF = (i: number) => ((i % 3) + 1) as 1 | 2 | 3;
  for (const priorities of [[1, 2], [1, 2, 3], [3], [2]] as (1 | 2 | 3)[][]) {
    it(`with priorities ${priorities.join(', ')} chosen, everything of them is seen in time and nothing else new`, async () => {
      const finalReviewDays = 3;
      const plan = {
        activations: on(L1),
        assessments: [
          dated(14, { finalReviewDays, priorities, examDateSetAt: new Date(NOW).toISOString() }),
        ],
      };
      const withPriority = (c: CardSummary) =>
        c.deckId === L1 ? { ...c, priority: PRIORITY_OF(Number(c.noteGuid.slice(-2))) } : c;
      const ownBy = (deckId: string, n: number): [number, number, number] =>
        deckId === L1 ? [10, 10, 10] : deckId === L1_EXTRAS ? [0, 0, n] : [n, 0, 0];
      const repository = localStudyRepository(null, PREFS);
      const chosen = (c: CardSummary) =>
        (c.deckId === L1 || c.deckId === L1_EXTRAS) && priorities.includes(priorityOf(c));
      for (let day = 0; day <= 14; day++) {
        let now = NOW + day * DAY;
        vi.setSystemTime(now);
        const today = timingFor(PREFS, now).today;
        const dayStart = new Date(dayStartsAt(today, PREFS.timeZone, PREFS.dayStartsAt) * 1000);
        const cards = study(plan).deck.cards.map(withPriority);
        await repository.setCardPriorities(
          prioritiesToCopy(cards, await repository.cards([L1, L1_EXTRAS, L2])),
        );
        const progress = await repository.deckProgress(dayStart);
        const data = study(plan, await repository.cards([L1, L1_EXTRAS, L2]), { progress });
        data.deck.cards = cards;
        data.decks = data.decks.map((d) => ({ ...d, ownByPriority: ownBy(d.id, d.ownCards ?? 0) }));
        const session = new StudyDriver(data, ASSESSMENT, repository);
        session.showNext();
        const said = session.counts().new;
        const view = assessmentView({
          decks: data.decks,
          plan: data.plan,
          progress,
          assessmentId: ASSESSMENT,
          today,
          prefs: PREFS,
        });
        expect(said, `day ${day}`).toBe(view.pace.kind === 'computed' ? view.pace.newPerDay : 0);
        let shown = 0;
        for (let i = 0; i < 400 && session.shown; i++) {
          const entry = session.shown.entry;
          if (entry.kind === 'new') {
            shown++;
            expect(chosen(cards.find((c) => c.noteGuid === entry.noteGuid)!)).toBe(true);
          }
          session.reveal();
          session.answer(3);
          now += 8000;
          vi.setSystemTime(now);
        }
        await session.saved();
        expect(shown, `day ${day}`).toBe(said);
        if (day === 14 - finalReviewDays - 1) {
          const seen = (await repository.cards([L1, L1_EXTRAS])).filter((r) => r.phase !== 'new');
          expect(seen).toHaveLength(cards.filter(chosen).length);
        }
      }
    });
  }

  // The choice changed on day 5, as the student would on the assessment's page. Each session copies the priority of the
  // rows it created when it ends (useSessionLifecycle), before the figures of the next one are read.
  const CHANGES: [(1 | 2 | 3)[], (1 | 2 | 3)[]][] = [
    [
      [1, 2],
      [1, 2, 3],
    ],
    [[1, 2, 3], [1]],
    [[3], [1, 2]],
  ];
  for (const [before, after] of CHANGES) {
    it(`from ${before.join(', ')} to ${after.join(', ')} on day 5: all of the new choice is seen in time, and nothing new of the rest after`, async () => {
      const finalReviewDays = 3;
      const planOf = (priorities: (1 | 2 | 3)[]) => ({
        activations: on(L1),
        assessments: [
          dated(14, { finalReviewDays, priorities, examDateSetAt: new Date(NOW).toISOString() }),
        ],
      });
      const withPriority = (c: CardSummary) =>
        c.deckId === L1 ? { ...c, priority: PRIORITY_OF(Number(c.noteGuid.slice(-2))) } : c;
      const ownBy = (deckId: string, n: number): [number, number, number] =>
        deckId === L1 ? [10, 10, 10] : deckId === L1_EXTRAS ? [0, 0, n] : [n, 0, 0];
      const repository = localStudyRepository(null, PREFS);
      const inL1 = (c: CardSummary) => c.deckId === L1 || c.deckId === L1_EXTRAS;
      for (let day = 0; day <= 14; day++) {
        const chosen = day < 5 ? before : after;
        const plan = planOf(chosen);
        let now = NOW + day * DAY;
        vi.setSystemTime(now);
        const today = timingFor(PREFS, now).today;
        const dayStart = new Date(dayStartsAt(today, PREFS.timeZone, PREFS.dayStartsAt) * 1000);
        const cards = study(plan).deck.cards.map(withPriority);
        const progress = await repository.deckProgress(dayStart);
        const data = study(plan, await repository.cards([L1, L1_EXTRAS, L2]), { progress });
        data.deck.cards = cards;
        data.decks = data.decks.map((d) => ({ ...d, ownByPriority: ownBy(d.id, d.ownCards ?? 0) }));
        const session = new StudyDriver(data, ASSESSMENT, repository);
        session.showNext();
        const said = session.counts().new;
        let shown = 0;
        for (let i = 0; i < 400 && session.shown; i++) {
          const entry = session.shown.entry;
          if (entry.kind === 'new') {
            shown++;
            const c = cards.find((x) => x.noteGuid === entry.noteGuid)!;
            expect(inL1(c) && chosen.includes(priorityOf(c)), `day ${day}`).toBe(true);
          }
          session.reveal();
          session.answer(3);
          now += 8000;
          vi.setSystemTime(now);
        }
        await session.saved();
        expect(shown, `day ${day}`).toBe(said);
        await repository.setCardPriorities(
          prioritiesToCopy(cards, await repository.cards([L1, L1_EXTRAS, L2])),
        );
        if (day === 14 - finalReviewDays - 1) {
          const seen = new Set(
            (await repository.cards([L1, L1_EXTRAS]))
              .filter((r) => r.phase !== 'new')
              .map((r) => r.noteGuid),
          );
          const missing = cards.filter(
            (c) => inL1(c) && after.includes(priorityOf(c)) && !seen.has(c.noteGuid),
          );
          expect(missing).toEqual([]);
        }
      }
    });
  }

  it('without a date too, the cards of a note come out the same day, up to the day’s number', async () => {
    const plan = { activations: on(L1), assessments: [] };
    const data = study(plan, []);
    data.deck.cards = data.deck.cards.map((c, i) => ({
      ...c,
      noteGuid: `big-${Math.floor(i / 8)}`,
      ord: i % 8,
    }));
    const session = new StudyDriver(data, ASSESSMENT, localStudyRepository(null, PREFS));
    session.showNext();
    const newOnes: string[] = [];
    for (let i = 0; i < 300 && session.shown; i++) {
      if (session.shown.entry.kind === 'new') newOnes.push(session.shown.entry.noteGuid);
      session.reveal();
      session.answer(3);
    }
    await session.saved();
    expect(newOnes).toHaveLength(DEFAULT_NEW_PER_DAY);
    const perNote = [...new Set(newOnes)].map((n) => newOnes.filter((x) => x === n).length);
    expect(perNote).toEqual([8, 8, DEFAULT_NEW_PER_DAY - 16]);
  });

  it('the demo counts what is late as the database does', async () => {
    const repository = localStudyRepository(null, PREFS);
    const late = (i: number) => {
      const c = card(L1, i);
      return repository.recordReview({
        card: c,
        expectedUpdatedAt: null,
        rating: 3,
        queueBefore: 'review',
        interval: 2,
        lastInterval: 2,
        durationMs: 4000,
        // Answered now: the database refuses an answer more than a day away.
        state: {
          ...review(c),
          due: new Date(NOW - 3 * DAY).toISOString(),
          lastReview: new Date().toISOString(),
        },
        bury: [],
        buriedUntil: null,
      });
    };
    await late(0);
    await late(1);
    await late(2);
    const dayStart = new Date(NOW - 3_600_000);
    const overdue = async () => (await repository.deckProgress(dayStart))[0]!.overdue;
    expect(await overdue()).toBe(3);
    await repository.bury([card(L1, 0)], dayStart, false);
    expect(await overdue()).toBe(2);
    await repository.bury([card(L1, 1)], new Date(dayStart.getTime() - DAY), false);
    expect(await overdue()).toBe(2);
    await repository.bury([card(L1, 2)], new Date(NOW + DAY), false);
    expect(await overdue()).toBe(1);
  });
});

function answered(ratings: Rating[]) {
  const config = configFromAnki({ new: { perDay: 20, bury: true, delays: [1, 10] }, rev: {} });
  const key = { noteGuid: 'a', ord: 0, deckId: L1 };
  let card: CardRecord = newCard(0);
  let t = NOW / 1000;
  const stops: { day: number; card: CardRecord }[] = [];
  for (const rating of ratings) {
    const timing = schedTiming(t, 'America/Santiago', 4);
    const kind =
      card.queue === 'new' ? ('new' as const) : card.queue === 'review' ? 'review' : 'learning';
    const entry = { ...key, kind };
    const states = schedulingStates(entry, card, config, timing);
    card = answerCard(key, card, rating, config, timing, {}, states).card;
    t += card.queue === 'review' ? card.interval * 86_400 : 600;
    stops.push({ day: Math.round((t - NOW / 1000) / 86_400), card });
  }
  return stops;
}

describe('what is said about a card is what the scheduler does', () => {
  it('the days a card comes back, for the time the plan takes', () => {
    const days = answered([3, 3, 3, 3, 3, 3])
      .filter((s) => s.card.queue === 'review')
      .map((s) => s.day);
    expect(days.slice(0, REVIEW_AT_DAY.length)).toEqual(REVIEW_AT_DAY);
  });

  it('«difícil» is failing a card twice, not once', () => {
    const c = card(L1, 0);
    const after = (ratings: Rating[]) => {
      const { difficulty, lapses } = answered(ratings).at(-1)!.card;
      return isHard(review(c, { difficulty: difficulty!, lapses }));
    };
    expect(after([3, 3, 3])).toBe(false);
    expect(after([1, 3, 3])).toBe(false);
    expect(after([3, 3, 1, 3])).toBe(false);
    expect(after([1, 1, 3, 3])).toBe(true);
    expect(after([3, 3, 1, 3, 1, 3])).toBe(true);
    expect(after([1, 3, 3, 1, 3])).toBe(true);
  });
});

describe('dominio', () => {
  const plan = { activations: on(L1) };

  it('with nothing seen, none', () => {
    const m = masteryByDeck(study(plan));
    expect(m.has(L1)).toBe(false);
    expect(m.has(ASSESSMENT)).toBe(false);
    expect(masteryPercent(0)).toBe(0);
  });

  it('the average over the cards seen only, so it does not start at 0', () => {
    const rows = Array.from({ length: 15 }, (_, i) =>
      review(card(L1, i), { lastReview: new Date(NOW).toISOString() }),
    );
    const m = masteryByDeck(study(plan, rows));
    expect(m.get(L1)).toBeCloseTo(1, 5);
    expect(m.get(ASSESSMENT)).toBeCloseTo(1, 5);
    expect(masteryPercent(m.get(L1)!)).toBe(100);
  });

  it('it goes down with time', () => {
    const data = study(
      plan,
      Array.from({ length: 20 }, (_, i) => review(card(L1, i))),
    );
    const now = masteryByDeck(data).get(L1)!;
    const later = masteryByDeck(data, NOW + 30 * DAY).get(L1)!;
    expect(later).toBeLessThan(now);
    expect(later).toBeGreaterThan(0);
  });

  it('priority 3 counts only if it is chosen', () => {
    const rows = Array.from({ length: 6 }, (_, i) =>
      review(card(L1_EXTRAS, i), { lastReview: new Date(NOW).toISOString() }),
    );
    const off = masteryByDeck(study(plan, rows));
    expect(off.has(L1)).toBe(false);
    const inc = masteryByDeck(
      study(
        {
          ...plan,
          assessments: [{ deckId: ASSESSMENT, newPerDay: null, priorities: [3] }],
        },
        rows,
      ),
    );
    expect(inc.get(L1)).toBeCloseTo(1, 5);
  });

  it('a card under «No mostrar más» does not count', () => {
    const rows = [
      review(card(L1, 0), { suspended: true, lastReview: new Date(NOW).toISOString() }),
    ];
    expect(masteryByDeck(study(plan, rows)).has(L1)).toBe(false);
    const row = blankRow(card(L1, 1));
    const only = masteryByDeck(study(plan, [{ ...row, suspended: true }]));
    expect(only.has(L1)).toBe(false);
  });

  it('miles of cards: the work grows with them, not with their square', () => {
    let reads = 0;
    const counted = <T extends object>(of: T): T =>
      new Proxy(of, {
        get: (target, key) => {
          reads++;
          return Reflect.get(target, key) as unknown;
        },
      });
    const readsFor = (size: number) => {
      const many = Array.from({ length: size }, (_, i) => card(L1, i));
      const data = study(plan);
      const big: StudyData = {
        ...data,
        deck: { ...data.deck, cards: counted(many.map(counted)) },
        rows: new Map(many.map((c) => [cardKey(c), counted(review(c))])),
      };
      reads = 0;
      expect(masteryByDeck(big).get(ASSESSMENT)).toBeGreaterThan(0);
      return reads;
    };
    const one = readsFor(1000);
    expect(one).toBeGreaterThan(1000);
    expect(readsFor(2000)).toBeLessThanOrEqual(2.2 * one);
  });
});

describe('the final review', () => {
  const plan = { activations: on(L1) };

  it('«difícil»: a high difficulty, forgotten twice or a leech', () => {
    const c = card(L1, 0);
    expect(isHard(review(c))).toBe(false);
    expect(isHard(review(c, { difficulty: 8 }))).toBe(true);
    expect(isHard(review(c, { lapses: 2 }))).toBe(true);
    expect(isHard(review(c, { leech: true }))).toBe(true);
  });

  it('what was seen, and not what is under «No mostrar más» nor of a priority not chosen', () => {
    const rows = [
      review(card(L1, 0)),
      review(card(L1, 1), { suspended: true }),
      review(card(L1_EXTRAS, 0)),
      review(card(L2, 0)),
      blankRow(card(L1, 2)),
    ];
    const keys = reviewPools(study(plan, rows, {}, ASSESSMENT)).all.map((c) => c.noteGuid);
    expect(keys.sort()).toEqual([card(L1, 0).noteGuid, card(L2, 0).noteGuid].sort());
    const inc = study(
      { ...plan, assessments: [{ deckId: ASSESSMENT, newPerDay: null, priorities: [1, 2, 3] }] },
      rows,
      {},
      ASSESSMENT,
    );
    expect(reviewPools(inc).all).toHaveLength(3);
  });

  it('the marked and the difficult ones', () => {
    const rows = [
      review(card(L1, 0)),
      review(card(L1, 1), { flag: 1 }),
      review(card(L1, 2), { difficulty: 8 }),
    ];
    const data = study(plan, rows, {}, ASSESSMENT);
    const { hard } = reviewPools(data);
    expect(hard.map((c) => c.noteGuid).sort()).toEqual([
      card(L1, 1).noteGuid,
      card(L1, 2).noteGuid,
    ]);
    const marks = new Map([
      [cardKey(card(L1, 0)), 1],
      [cardKey(card(L1, 1)), 0],
    ]);
    expect(
      reviewPools(data, marks)
        .hard.map((c) => c.noteGuid)
        .sort(),
    ).toEqual([card(L1, 0).noteGuid, card(L1, 2).noteGuid]);
  });

  it('starts by what one is closer to forgetting, with siblings apart', () => {
    const old = new Date(NOW - 40 * DAY).toISOString();
    const rows = [
      review(card(L1, 0), { lastReview: new Date(NOW - DAY).toISOString() }),
      review(card(L1, 1), { lastReview: old }),
      review(card(L1, 2), { lastReview: old, ord: 1, noteGuid: card(L1, 1).noteGuid }),
      review(card(L1, 3), { lastReview: new Date(NOW - 20 * DAY).toISOString() }),
    ];
    const data = study(plan, rows, {}, ASSESSMENT);
    data.deck.cards.push({ ...card(L1, 1), ord: 1 });
    const { all } = reviewPools(data);
    expect(all[0]!.noteGuid).toBe(card(L1, 1).noteGuid);
    for (let i = 1; i < all.length; i++) {
      expect(all[i]!.noteGuid).not.toBe(all[i - 1]!.noteGuid);
    }
    expect(all).toHaveLength(4);
  });

  it('«Otra vez» goes back to the end of the round, «Bien» takes it out', () => {
    const a = card(L1, 0);
    const b = card(L1, 1);
    let round = startRound([a, b]);
    expect(answerRound(round, 'good')).toBe(round);
    round = answerRound(revealCard(round), 'again');
    expect(round).toMatchObject({ queue: [b, a], again: 1, done: 0, revealed: false });
    round = answerRound(revealCard(round), 'good');
    round = answerRound(revealCard(round), 'again');
    expect(round.queue).toEqual([a]);
    round = answerRound(revealCard(round), 'good');
    expect(round).toMatchObject({ queue: [], total: 2, done: 2, again: 2 });
  });
});
