// Tests, with the real scheduler and a student who answers «Bien» to all, that in simple mode (no sibling buried) the
// masks of an occlusion all come out and are reviewed: with a test date and without one, the backlog never grows.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { dayStartsAt } from '@qv/srs';
import type { CardSummary, DeckDetail } from '@qv/schema';
import {
  assessmentView,
  blankRow,
  cardKey,
  dateOfDay,
  EMPTY_PLAN,
  timingFor,
  treeDecks,
} from '@qv/study';
import type { StudyData } from '@qv/study';
import { defaultPreferences, localStudyRepository } from '../../progress/api/repository';
import type { StoredCard, StudyRepository } from '../../progress/api/repository';
import { StudyDriver } from '../../../test/StudyDriver';

const NOW = Date.parse('2026-11-01T15:00:00Z');
const DAY = 86_400_000;
const PREFS = { ...defaultPreferences('America/Santiago'), welcomeSeen: true };
const TODAY = timingFor(PREFS, NOW).today;

const COURSE = '3';
const ASSESSMENT = '4';
const LECTURE = '51';

interface Week {
  notes: number;
  masks: number;
}

function deckTree(cardCount: number) {
  const deck = (id: string, name: string, parentId: string | null) => ({
    id,
    name,
    parentId,
    preset: 'Default',
    courseId: 'c',
    assessmentId: null,
    semester: 1,
    noteCount: 0,
    cardCount: name.split('::').length > 3 ? cardCount : 0,
  });
  return treeDecks([
    deck('1', 'R', null),
    deck('2', 'R::S', '1'),
    deck(COURSE, 'R::S::C', '2'),
    deck(ASSESSMENT, 'R::S::C::A', COURSE),
    deck(LECTURE, 'R::S::C::A::L1', ASSESSMENT),
  ]);
}

const masksOf = ({ notes, masks }: Week): CardSummary[] =>
  Array.from({ length: notes * masks }, (_, i) => ({
    noteGuid: `occlusion-${Math.floor(i / masks)}`,
    ord: i % masks,
    deckId: LECTURE,
    code: null,
    version: null,
    kind: 'occlusion',
    text: '',
  }));

function studyData(
  week: Week,
  examIn: number | null,
  repository: StudyRepository,
  rowsOf: () => Promise<StoredCard[]> = () => repository.cards([LECTURE]),
) {
  const cards = masksOf(week);
  const deck: DeckDetail = {
    id: ASSESSMENT,
    name: 'A',
    fullName: 'R::S::C::A',
    description: '',
    courseId: 'c',
    assessmentId: null,
    preset: 'Default',
    noteCount: week.notes,
    cardCount: cards.length,
    subdecks: [
      {
        id: LECTURE,
        name: 'R::S::C::A::L1',
        parentId: ASSESSMENT,
        preset: 'Default',
        cardCount: 0,
      },
    ],
    cards,
    presets: [],
  };
  return async (dayStart: Date): Promise<StudyData> => ({
    deck,
    decks: deckTree(cards.length),
    authorPresets: [
      { name: 'Default', config: { new: { perDay: 20, bury: true }, rev: { perDay: 200 } } },
    ],
    rows: new Map((await rowsOf()).map((r) => [cardKey(r), r])),
    answers: [],
    prefs: PREFS,
    presets: [],
    settings: [],
    plan: {
      ...EMPTY_PLAN,
      activations: [{ deckId: LECTURE, active: true }],
      assessments: [
        {
          deckId: ASSESSMENT,
          newPerDay: 20,
          examDate: examIn === null ? null : dateOfDay(TODAY + examIn),
          examDateSetAt: new Date(NOW).toISOString(),
          finalReviewDays: 3,
        },
      ],
    },
    progress: await repository.deckProgress(dayStart),
  });
}

// Due on an earlier day and not answered yet, buried or not: deck_progress() leaves out what a sibling buried until
// today, which is how this backlog stayed out of sight.
const lateOn = (data: StudyData, dayStart: Date) =>
  [...data.rows.values()].filter(
    (r) => r.interday && r.due !== null && Date.parse(r.due) < dayStart.getTime() - DAY / 2,
  ).length;

/** The masks answered for the first time on that day. */
const newOn = (answeredOn: ReadonlyMap<string, Set<number>>, day: number) =>
  [...answeredOn.values()].filter((d) => Math.min(...d) === day).length;

/**
 * Day by day until the day before the test: the backlog each morning, the new masks the day said and those that came
 * out, and, at the end, the masks never reviewed.
 */
async function simulate(week: Week, days: number, examIn: number | null) {
  const repository = localStudyRepository(null, PREFS);
  const data = studyData(week, examIn, repository);
  const answeredOn = new Map<string, Set<number>>();
  const backlog: number[] = [];
  const newPerDay: number[] = [];
  const promised: number[] = [];
  let newTwiceInANote = 0;
  for (let day = 0; day < days; day++) {
    let now = NOW + day * DAY;
    vi.setSystemTime(now);
    const today = timingFor(PREFS, now).today;
    const dayStart = new Date(dayStartsAt(today, PREFS.timeZone, PREFS.dayStartsAt) * 1000);
    const opened = await data(dayStart);
    backlog.push(lateOn(opened, dayStart));
    const session = new StudyDriver(opened, ASSESSMENT, repository);
    session.showNext();
    promised.push(session.counts().new);
    const newNotes = new Set<string>();
    for (let i = 0; i < 2000 && session.shown; i++) {
      const { entry } = session.shown;
      const key = cardKey(entry);
      if (entry.kind === 'new') {
        if (newNotes.has(entry.noteGuid)) newTwiceInANote++;
        newNotes.add(entry.noteGuid);
      }
      answeredOn.set(key, (answeredOn.get(key) ?? new Set()).add(day));
      session.reveal();
      session.answer(3);
      now += 8000;
      vi.setSystemTime(now);
    }
    await session.saved();
    newPerDay.push(newOn(answeredOn, day));
  }
  const seen = [...answeredOn.values()];
  return {
    backlog,
    newPerDay,
    promised,
    newTwiceInANote,
    seen: seen.length,
    neverReviewed: seen.filter((d) => d.size === 1).length,
  };
}

/** Nothing saved: the rows go from one day to the next in the session's own state. */
function noSaving(): StudyRepository {
  return {
    ...localStudyRepository(null, PREFS),
    recordReview: async () => ({ updatedAt: 'saved' }),
    bury: async () => {},
    cards: async () => [],
  };
}

/** Every mask learned long ago and due 3 days ago: the student comes back after some days away. */
const away = (week: Week): StoredCard[] =>
  masksOf(week).map((c) => ({
    ...blankRow(c),
    phase: 'review',
    interday: true,
    due: new Date(NOW - 3 * DAY).toISOString(),
    interval: 10,
    stability: 10,
    difficulty: 5,
    reps: 3,
    lastReview: new Date(NOW - 13 * DAY).toISOString(),
    updatedAt: new Date(NOW - 13 * DAY).toISOString(),
  }));

beforeEach(() => {
  vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
});
afterEach(() => {
  vi.useRealTimers();
});

describe('the masks of an occlusion in simple mode, with the real scheduler', () => {
  it('10 occlusions of 12 masks, the test in 9 days: all of them seen and reviewed, and nothing late', async () => {
    const { backlog, seen, neverReviewed, newPerDay, promised } = await simulate(
      { notes: 10, masks: 12 },
      9,
      9,
    );
    expect(newPerDay).toEqual(promised);
    expect(seen).toBe(120);
    expect(neverReviewed).toBe(0);
    expect(backlog).toEqual(Array.from({ length: 9 }, () => 0));
  });

  it('20 occlusions of 10 masks, the test in 14 days: the same', async () => {
    const { backlog, seen, neverReviewed, newPerDay, promised } = await simulate(
      { notes: 20, masks: 10 },
      14,
      14,
    );
    expect(newPerDay).toEqual(promised);
    expect(seen).toBe(200);
    expect(neverReviewed).toBe(0);
    expect(backlog).toEqual(Array.from({ length: 14 }, () => 0));
  });

  // 18 days: with the reviews of a note buried, this week's backlog started on day 13 without a date; with the new
  // ones buried, 85 of the 120 masks had come out by then.
  it('without a date the new masks of a note come out together, all in six days, and nothing gets late', async () => {
    const { backlog, newTwiceInANote, seen, newPerDay, promised } = await simulate(
      { notes: 10, masks: 12 },
      18,
      null,
    );
    expect(newPerDay).toEqual(promised);
    expect(newTwiceInANote).toBeGreaterThan(0);
    expect(newPerDay.slice(0, 7)).toEqual([20, 20, 20, 20, 20, 20, 0]);
    expect(seen).toBe(120);
    expect(backlog).toEqual(Array.from({ length: 18 }, () => 0));
  });
});

describe('the plan to catch up, with the real scheduler', () => {
  it('is kept by a student who does each day what is due today plus the number it gives', async () => {
    const week = { notes: 10, masks: 12 };
    let rows = away(week);
    const data = studyData(week, null, noSaving(), async () => rows);
    const today = timingFor(PREFS, NOW).today;
    const start = (day: number) =>
      new Date(dayStartsAt(today + day, PREFS.timeZone, PREFS.dayStartsAt) * 1000);
    const first = await data(start(0));
    const late = lateOn(first, start(0));
    const plan = assessmentView({
      decks: first.decks,
      plan: first.plan,
      progress: [
        {
          deckId: LECTURE,
          seen: rows.length,
          newSuspended: 0,
          overdue: late,
          newToday: 0,
          newYesterday: 0,
        },
      ],
      assessmentId: ASSESSMENT,
      today,
      prefs: PREFS,
    }).catchUp!;
    expect(plan).toEqual({ overdue: 120, perDay: 25, days: 5 });
    for (let day = 0; day < plan.days; day++) {
      let now = NOW + day * DAY;
      vi.setSystemTime(now);
      const opened = await data(start(day));
      const dueToday =
        [...opened.rows.values()].filter(
          (r) => r.due !== null && Date.parse(r.due) < start(day + 1).getTime(),
        ).length - lateOn(opened, start(day));
      const session = new StudyDriver(opened, ASSESSMENT, noSaving());
      session.showNext();
      for (let i = 0; i < dueToday + plan.perDay && session.shown; i++) {
        session.reveal();
        session.answer(3);
        now += 8000;
        vi.setSystemTime(now);
      }
      await session.saved();
      rows = [...session.state.data.rows.values()];
    }
    expect(lateOn(await data(start(plan.days)), start(plan.days))).toBe(0);
  });
});
