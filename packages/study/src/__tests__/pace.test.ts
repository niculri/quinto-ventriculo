// Tests the assessment mode's pure functions: calendar days, the pace, the minutes of a plan, the choices of
// final-review days and the summaries.

import { dayStartsAt, schedTiming } from '@qv/srs';
import { describe, expect, it } from 'vitest';
import { defaultPreferences } from '../preferences';
import type { DeckProgress } from '@qv/schema/user';
import {
  UNREALISTIC_MINUTES,
  assessmentFacts,
  assessmentPaces,
  assessmentView,
  computePace,
  examSummary,
  nearestExamText,
  newAtDayStart,
  paceOptions,
  paceRose,
  planMinutes,
} from '../pace';
import { LONGEST_CATCH_UP, LONGEST_STATUS, paceStatus } from '../paceText';
import type { AssessmentFacts } from '../paceTypes';
import { catchUpText } from '../catchUp';
import { dateOfDay, dayOfDate, daysLeftText, isExamDate, longDate, shortDate } from '../examDate';
import { EMPTY_PLAN } from '../simple';
import type { StudyPlan } from '../simple';

const ASSESSMENT = '4';
const L1 = '51';
const L1_EXTRAS = '61';
const L2 = '52';
const OTHER = '9';
const OTHER_L = '91';

const DECKS = [
  { id: '3', name: 'R::S::C', ownCards: 0 },
  { id: ASSESSMENT, name: 'R::S::C::A', ownCards: 0 },
  { id: L1, name: 'R::S::C::A::08 - L1', ownCards: 100 },
  // Its cards are all of priority 3, which the student does not study by default.
  {
    id: L1_EXTRAS,
    name: 'R::S::C::A::08 - L1::Extras',
    ownCards: 40,
    ownByPriority: [0, 0, 40] as [number, number, number],
  },
  { id: L2, name: 'R::S::C::A::09 - L2', ownCards: 60 },
  { id: OTHER, name: 'R::S::C::B', ownCards: 0 },
  { id: OTHER_L, name: 'R::S::C::B::01 - L', ownCards: 500 },
];

const TODAY = dayOfDate('2026-11-01');
const inDays = (n: number) => dateOfDay(TODAY + n);

const plan = (over: Partial<StudyPlan> = {}): StudyPlan => ({
  ...EMPTY_PLAN,
  activations: [{ deckId: L1, active: true }],
  ...over,
});
const dated = (days: number, over: object = {}) => ({
  deckId: ASSESSMENT,
  newPerDay: 15,
  examDate: inDays(days),
  ...over,
});
const row = (deckId: string, over: Partial<DeckProgress> = {}): DeckProgress => ({
  deckId,
  seen: 0,
  newSuspended: 0,
  overdue: 0,
  newToday: 0,
  newYesterday: 0,
  ...over,
});
const facts = (over: Partial<AssessmentFacts> = {}): AssessmentFacts => ({
  newLeft: 100,
  newToday: 0,
  newYesterday: 0,
  seen: 0,
  overdue: 0,
  anyOn: true,
  unitsOff: 0,
  offKind: 'lecture',
  ...over,
});

describe('the days left', () => {
  it('a calendar day is the scheduler’s day number, whatever the zone', () => {
    for (const zone of ['America/Santiago', 'Asia/Tokyo', 'UTC']) {
      const noon = dayStartsAt(dayOfDate('2026-11-05'), zone, 12);
      expect(schedTiming(noon, zone, 4).today).toBe(dayOfDate('2026-11-05'));
    }
  });

  it('before the rollover hour it is still yesterday: the day is not shifted', () => {
    const zone = 'America/Santiago';
    const day = dayOfDate('2026-11-05');
    const startOfDay = dayStartsAt(day, zone, 4);
    expect(schedTiming(startOfDay - 60, zone, 4).today).toBe(day - 1);
    expect(schedTiming(startOfDay + 60, zone, 4).today).toBe(day);
    // The test is on the 5th: at 3:59 of that day there is still one to go; at 4:01, none.
    expect(day - schedTiming(startOfDay - 60, zone, 4).today).toBe(1);
    expect(day - schedTiming(startOfDay + 60, zone, 4).today).toBe(0);
  });

  it('0 days left on the day of the test', () => {
    expect(daysLeftText(0)).toBe('Hoy es la prueba');
    expect(daysLeftText(1)).toBe('Falta 1 día');
    expect(daysLeftText(12)).toBe('Faltan 12 días');
    expect(computePace({ examDate: inDays(0) }, facts(), TODAY, 15)).toMatchObject({ daysLeft: 0 });
  });

  it('a date field takes dates and not what it goes through while somebody types', () => {
    expect(isExamDate('2026-11-05')).toBe(true);
    expect(isExamDate('')).toBe(false);
    expect(isExamDate('0020-11-05')).toBe(false);
    expect(isExamDate('2026-02-30')).toBe(false);
    expect(isExamDate('2000-01-01')).toBe(true);
    expect(isExamDate('1999-12-31')).toBe(false);
    expect(isExamDate('2100-12-31')).toBe(true);
    expect(isExamDate('2101-01-01')).toBe(false);
    expect(dateOfDay(dayOfDate('2026-11-05'))).toBe('2026-11-05');
    expect(longDate('2026-11-05')).toBe('5 de noviembre');
    expect(shortDate('2026-11-05')).toBe('5 nov');
  });
});

describe('what is in an assessment', () => {
  it('counts what is left of what is turned on, of the priorities studied (1 and 2 by default)', () => {
    const f = assessmentFacts(
      DECKS,
      plan(),
      [row(L1, { seen: 30, newSuspended: 5 }), row(OTHER_L, { seen: 3 })],
      ASSESSMENT,
    );
    expect(f).toMatchObject({ newLeft: 65, seen: 30, anyOn: true, unitsOff: 1 });
  });

  it('with priority 3 chosen, it counts; with only 3, the rest does not', () => {
    const all = plan({
      assessments: [{ deckId: ASSESSMENT, newPerDay: null, priorities: [1, 2, 3] }],
    });
    expect(assessmentFacts(DECKS, all, [], ASSESSMENT).newLeft).toBe(140);
    const p3 = plan({ assessments: [{ deckId: ASSESSMENT, newPerDay: null, priorities: [3] }] });
    expect(assessmentFacts(DECKS, p3, [], ASSESSMENT)).toMatchObject({ newLeft: 40, anyOn: true });
  });

  it('an assessment with cards only of 3 counts them until the student chooses', () => {
    const only3 = DECKS.map((d) =>
      d.id === L1 || d.id === L2
        ? { ...d, ownCards: 0, ownByPriority: [0, 0, 0] as [number, number, number] }
        : d,
    );
    expect(assessmentFacts(only3, plan(), [], ASSESSMENT)).toMatchObject({
      newLeft: 40,
      anyOn: true,
    });
    const chosen = plan({
      assessments: [{ deckId: ASSESSMENT, newPerDay: null, priorities: [1, 2] }],
    });
    expect(assessmentFacts(only3, chosen, [], ASSESSMENT)).toMatchObject({
      newLeft: 0,
      anyOn: false,
    });
  });

  it('a lecture on without cards of the priorities chosen is as if nothing were on, not as finished', () => {
    const onlyL2 = plan({
      activations: [{ deckId: L2, active: true }],
      assessments: [{ deckId: ASSESSMENT, newPerDay: null, priorities: [3] }],
    });
    const f = assessmentFacts(DECKS, onlyL2, [], ASSESSMENT);
    expect(f).toMatchObject({ newLeft: 0, anyOn: false });
    expect(computePace({ examDate: inDays(12) }, f, TODAY, 15).kind).toBe('nothing-on');
  });

  it('what was seen counts against its own priority, when the database says which', () => {
    const split = DECKS.map((d) =>
      d.id === L1 ? { ...d, ownByPriority: [60, 40, 0] as [number, number, number] } : d,
    );
    const seen = row(L1, {
      seen: 70,
      newSuspended: 5,
      seenByPriority: [60, 10, 0],
      newSuspendedByPriority: [0, 5, 0],
    });
    expect(assessmentFacts(split, plan(), [seen], ASSESSMENT).newLeft).toBe(25);
    // Without the split, all that was seen is taken as chosen.
    const plain = row(L1, { seen: 70, newSuspended: 5 });
    expect(assessmentFacts(split, plan(), [plain], ASSESSMENT).newLeft).toBe(25);
    expect(assessmentFacts(split, plan(), [seen], ASSESSMENT).seenByPriority).toEqual([60, 10, 0]);
    const both = [seen, row(L1_EXTRAS, { seen: 4, seenByPriority: [0, 0, 4] })];
    expect(assessmentFacts(split, plan(), both, ASSESSMENT).seenByPriority).toEqual([60, 10, 4]);
    expect(assessmentFacts(split, plan(), [plain], ASSESSMENT).seenByPriority).toBeUndefined();
    const only2 = plan({ assessments: [{ deckId: ASSESSMENT, newPerDay: null, priorities: [2] }] });
    expect(assessmentFacts(split, only2, [seen], ASSESSMENT).newLeft).toBe(25);
    expect(assessmentFacts(split, only2, [plain], ASSESSMENT).newLeft).toBe(0);
  });

  it('in a gymkana, only the new cards of the regions and sources chosen', () => {
    const gym = DECKS.map((d) =>
      d.id === L1
        ? {
            ...d,
            ownByPriority: [100, 0, 0] as [number, number, number],
            ownFacets: [
              { region: 'brazo', source: null, by: [30, 0, 0] as [number, number, number] },
              { region: 'mano', source: null, by: [50, 0, 0] as [number, number, number] },
            ],
          }
        : d,
    );
    const mano = plan({
      assessments: [{ deckId: ASSESSMENT, newPerDay: null, regions: ['mano'] }],
    });
    expect(assessmentFacts(gym, mano, [], ASSESSMENT).newLeft).toBe(70);
    const seen = row(L1, {
      seen: 25,
      newSuspended: 0,
      seenByPriority: [25, 0, 0],
      newSuspendedByPriority: [0, 0, 0],
      byFacet: [
        { region: 'brazo', source: null, seen: [20, 0, 0], newSuspended: [0, 0, 0] },
        { region: 'mano', source: null, seen: [5, 0, 0], newSuspended: [0, 0, 0] },
      ],
    });
    expect(assessmentFacts(gym, mano, [seen], ASSESSMENT).newLeft).toBe(65);
    expect(assessmentFacts(gym, plan(), [seen], ASSESSMENT).newLeft).toBe(75);
  });

  it('nothing turned on', () => {
    const f = assessmentFacts(DECKS, plan({ activations: [] }), [], ASSESSMENT);
    expect(f).toMatchObject({ newLeft: 0, anyOn: false, unitsOff: 2 });
  });

  it('a lecture turned off with nothing new left is not material left out', () => {
    const p = plan({
      activations: [
        { deckId: L1, active: true },
        { deckId: L2, active: false },
      ],
    });
    const f = assessmentFacts(DECKS, p, [row(L2, { seen: 60 })], ASSESSMENT);
    expect(f.unitsOff).toBe(0);
  });

  it('cards an author took out do not count against the others', () => {
    expect(assessmentFacts(DECKS, plan(), [row(L1, { seen: 999 })], ASSESSMENT).newLeft).toBe(0);
  });

  it('a course that goes by weeks says so, and by topics when its weeks have them', () => {
    const weeks = [
      { id: ASSESSMENT, name: 'R::S::C::A', ownCards: 0 },
      { id: L1, name: 'R::S::C::A::S3 - Columna', ownCards: 10 },
    ];
    expect(assessmentFacts(weeks, plan(), [], ASSESSMENT).offKind).toBe('week');
    const topics = [
      ...weeks,
      { id: L2, name: 'R::S::C::A::S3 - Columna::01 - Vértebras', ownCards: 5 },
    ];
    const f = assessmentFacts(topics, plan({ activations: [] }), [], ASSESSMENT);
    expect(f).toMatchObject({ offKind: 'topic', unitsOff: 1 });
    expect(
      paceStatus({ kind: 'finished', newPerDay: 0, daysLeft: 3 }, f, [], 3, false, false),
    ).toBe('Faltan 3 días · ya viste todo lo activado · 1 tema sin activar no cuenta.');
  });
});

describe('the new cards a day', () => {
  it('without a date, the student’s number', () => {
    expect(computePace(undefined, facts(), TODAY, 15)).toEqual({
      kind: 'none',
      newPerDay: 15,
      daysLeft: null,
    });
    expect(computePace({ examDate: null }, facts(), TODAY, 15).kind).toBe('none');
  });

  it('what is left ÷ the days left minus the final review, rounded up', () => {
    expect(computePace({ examDate: inDays(12) }, facts(), TODAY, 15)).toEqual({
      kind: 'computed',
      newPerDay: 12,
      daysLeft: 12,
    });
    expect(
      computePace({ examDate: inDays(12), finalReviewDays: 1 }, facts(), TODAY, 15).newPerDay,
    ).toBe(10);
    expect(
      computePace({ examDate: inDays(12), finalReviewDays: 7 }, facts(), TODAY, 15).newPerDay,
    ).toBe(20);
  });

  it('does not change while studying: what was answered today moves from one side to the other', () => {
    const before = computePace({ examDate: inDays(12) }, facts(), TODAY, 15);
    for (let answered = 1; answered <= 12; answered++) {
      const during = facts({ newLeft: 100 - answered, newToday: answered });
      expect(newAtDayStart(during)).toBe(100);
      expect(computePace({ examDate: inDays(12) }, during, TODAY, 15)).toEqual(before);
    }
  });

  it('the next day it is computed again, from what is left', () => {
    const tomorrow = facts({ newLeft: 88, newToday: 0, newYesterday: 12 });
    expect(computePace({ examDate: inDays(12) }, tomorrow, TODAY + 1, 15).newPerDay).toBe(11);
  });

  it('turning a lecture on recalculates it', () => {
    const setting = dated(12);
    const off = plan({ assessments: [setting] });
    const on = plan({
      assessments: [setting],
      activations: [
        { deckId: L1, active: true },
        { deckId: L2, active: true },
      ],
    });
    expect(assessmentPaces(DECKS, off, [], TODAY).get(ASSESSMENT)).toBe(12);
    expect(assessmentPaces(DECKS, on, [], TODAY).get(ASSESSMENT)).toBe(18);
  });

  it('a date that passed goes back to the student’s number, without an error', () => {
    expect(computePace({ examDate: inDays(-1) }, facts(), TODAY, 15)).toEqual({
      kind: 'past',
      newPerDay: 15,
      daysLeft: -1,
    });
  });

  it('the days of the final review give 0, up to the day of the test', () => {
    for (const days of [3, 2, 1, 0]) {
      expect(computePace({ examDate: inDays(days) }, facts(), TODAY, 15)).toMatchObject({
        kind: 'final-review',
        newPerDay: 0,
      });
    }
    expect(computePace({ examDate: inDays(4) }, facts(), TODAY, 15).kind).toBe('computed');
    expect(computePace({ examDate: inDays(1), finalReviewDays: 1 }, facts(), TODAY, 15).kind).toBe(
      'final-review',
    );
    expect(computePace({ examDate: inDays(2), finalReviewDays: 1 }, facts(), TODAY, 15).kind).toBe(
      'computed',
    );
  });

  it('with nothing turned on nothing is computed; with nothing new left, 0', () => {
    expect(
      computePace({ examDate: inDays(12) }, facts({ anyOn: false, newLeft: 0 }), TODAY, 15).kind,
    ).toBe('nothing-on');
    expect(computePace({ examDate: inDays(12) }, facts({ newLeft: 0 }), TODAY, 15)).toMatchObject({
      kind: 'finished',
      newPerDay: 0,
    });
  });

  it('a number of final-review days that is not one of the choices is the usual one: nothing breaks', () => {
    const viewOf = (finalReviewDays: number) =>
      assessmentView({
        decks: DECKS,
        plan: plan({ assessments: [dated(30, { finalReviewDays })] }),
        progress: [],
        assessmentId: ASSESSMENT,
        today: TODAY,
        prefs: defaultPreferences(),
      });
    const usual = viewOf(3);
    for (const days of [0, 2, 5, 10, -1]) {
      const view = viewOf(days);
      expect(view.pace).toEqual(usual.pace);
      expect(view.status).toBe(usual.status);
      expect(view.reviewDays).toBe(usual.reviewDays);
    }
    expect(computePace(dated(12, { finalReviewDays: 2 }), facts(), TODAY, 15).newPerDay).toBe(
      computePace(dated(12), facts(), TODAY, 15).newPerDay,
    );
  });

  it('only assessments with a date get a pace', () => {
    const p = plan({ assessments: [{ deckId: ASSESSMENT, newPerDay: 15 }] });
    expect(assessmentPaces(DECKS, p, [], TODAY).size).toBe(0);
  });
});

describe('the pace that rose', () => {
  const setting = { examDate: inDays(10), finalReviewDays: 3 };
  const pace = (f: AssessmentFacts) => computePace(setting, f, TODAY, 15);

  it('whoever did yesterday’s number is not told anything', () => {
    const f = facts({ newLeft: 87, newYesterday: 13 });
    expect(paceRose(pace(f), setting, f, TODAY - 5, TODAY)).toBe(false);
  });

  it('whoever left new cards undone is told', () => {
    const f = facts({ newLeft: 100, newYesterday: 0 });
    expect(pace(f).newPerDay).toBe(15);
    expect(paceRose(pace(f), setting, f, TODAY - 5, TODAY)).toBe(true);
  });

  it('on the day the date was put, nothing rose yet', () => {
    const f = facts({ newLeft: 100, newYesterday: 0 });
    expect(paceRose(pace(f), setting, f, TODAY, TODAY)).toBe(false);
    expect(paceRose(pace(f), setting, f, null, TODAY)).toBe(false);
  });
});

describe('the time it takes', () => {
  it('new cards take two answers and the reviews come on top, by the user’s time', () => {
    const base = { daysLeft: 30, finalDays: 3, seen: 0, medianAnswerMs: 15_000 };
    const few = planMinutes({ ...base, newPerDay: 10 });
    const many = planMinutes({ ...base, newPerDay: 100 });
    expect(many).toBeGreaterThan(few * 5);
    expect(few).toBeGreaterThanOrEqual(5);
    expect(few).toBeLessThanOrEqual(15);
    const slow = planMinutes({ ...base, newPerDay: 100, medianAnswerMs: 30_000 });
    expect(slow).toBeGreaterThan(many * 1.8);
  });

  it('answering in 2 s does not shorten the plan below 10 s an answer', () => {
    const base = { daysLeft: 30, finalDays: 3, seen: 0, newPerDay: 100 };
    const atFloor = planMinutes({ ...base, medianAnswerMs: 10_000 });
    expect(planMinutes({ ...base, medianAnswerMs: 2_000 })).toBe(atFloor);
    expect(atFloor).toBeLessThan(planMinutes({ ...base, medianAnswerMs: 15_000 }));
  });

  it('what was already seen also comes back', () => {
    const base = { newPerDay: 0, daysLeft: 12, finalDays: 3, medianAnswerMs: null };
    expect(planMinutes({ ...base, seen: 0 })).toBe(0);
    expect(planMinutes({ ...base, seen: 600 })).toBeGreaterThan(0);
  });

  it('the last days do not say hours for a few reviews, nor jump from one day to the next', () => {
    // 1.200 cards seen: answering the real decks with the scheduler, these days take about 20 minutes (not 2 h 55 min).
    const minutes = [0, 1, 2, 3, 4, 5].map((daysLeft) =>
      planMinutes({ newPerDay: 0, daysLeft, finalDays: 3, seen: 1200, medianAnswerMs: null }),
    );
    for (const m of minutes) {
      expect(m).toBeGreaterThanOrEqual(15);
      expect(m).toBeLessThanOrEqual(30);
    }
    expect(new Set(minutes).size).toBe(1);
  });

  it('adds up the reviews every day’s new cards still have before the test, in minutes rounded to five', () => {
    // 14 days of 100 new cards. The cards of the first two days come back twice (the 2nd day and the 14th, which
    // counts), the other twelve days’ once: 16 reviews per card a day over 15 days, and the cards a day at two
    // answers each: (200 + 1600 ÷ 15 × 1.15) answers of 15 s are 80.7 minutes.
    expect(
      planMinutes({ newPerDay: 100, daysLeft: 15, finalDays: 1, seen: 0, medianAnswerMs: null }),
    ).toBe(80);
    // 600 cards seen come back at one a fortnight each, 1.15 answers a review: 42.9 × 1.15 answers of 15 s.
    expect(
      planMinutes({ newPerDay: 0, daysLeft: 12, finalDays: 3, seen: 600, medianAnswerMs: null }),
    ).toBe(10);
  });

  it('a plan of two weeks says about what it takes', () => {
    // 1.285 cards in 14 days (117 a day): the scheduler gives 59 minutes on the first two days and 88 from then on.
    const m = planMinutes({
      newPerDay: 117,
      daysLeft: 14,
      finalDays: 3,
      seen: 0,
      medianAnswerMs: null,
    });
    expect(m).toBeGreaterThanOrEqual(60);
    expect(m).toBeLessThanOrEqual(95);
  });

  it('a pace that is too much says the time and what can be done, and never that one will make it', () => {
    const p = plan({
      activations: [
        { deckId: L1, active: true },
        { deckId: L2, active: true },
      ],
      assessments: [dated(6, { examDateSetAt: null })],
    });
    const decks = DECKS.map((d) => (d.id === L1 ? { ...d, ownCards: 4000 } : d));
    const view = assessmentView({
      decks,
      plan: p,
      progress: [],
      assessmentId: ASSESSMENT,
      today: TODAY,
      prefs: defaultPreferences(),
    });
    expect(view.options.find((o) => o.finalDays === 3)!.minutes).toBeGreaterThan(
      UNREALISTIC_MINUTES,
    );
    expect(view.unrealistic).toBe(true);
    expect(view.status).toMatch(/~\d+ h.* al día: con menos tiempo no alcanzas a ver todo/);
    expect(view.status).toMatch(/apagar clases o una prioridad, o elegir otra fecha/);
  });

  it('too much is more than UNREALISTIC_MINUTES: a plan of exactly that is still within reach', () => {
    const viewWith = (cards: number) =>
      assessmentView({
        decks: DECKS.map((d) => (d.id === L1 ? { ...d, ownCards: cards } : d)),
        plan: plan({ assessments: [dated(30)] }),
        progress: [],
        assessmentId: ASSESSMENT,
        today: TODAY,
        prefs: defaultPreferences(),
      });
    const minutesOf = (view: ReturnType<typeof viewWith>) =>
      view.options.find((o) => o.finalDays === 3)!.minutes;
    const exact = viewWith(3500);
    expect(minutesOf(exact)).toBe(UNREALISTIC_MINUTES);
    expect(exact.unrealistic).toBe(false);
    const over = viewWith(3600);
    expect(minutesOf(over)).toBe(UNREALISTIC_MINUTES + 5);
    expect(over.unrealistic).toBe(true);
  });

  it('each choice says what it means, or nothing if there is nothing to compute', () => {
    const options = paceOptions({ examDate: inDays(12) }, facts(), TODAY, null);
    expect(options.map((o) => o.newPerDay)).toEqual([10, 12, 20]);
    expect(options.every((o) => (o.minutes ?? 0) > 0)).toBe(true);
    expect(options.map((o) => o.lastNewDate)).toEqual([inDays(10), inDays(8), inDays(4)]);
    expect(paceOptions({ examDate: null }, facts(), TODAY, null).map((o) => o.newPerDay)).toEqual([
      null,
      null,
      null,
    ]);
    expect(
      paceOptions({ examDate: inDays(-2) }, facts(), TODAY, null).map((o) => o.minutes),
    ).toEqual([null, null, null]);
    const close = paceOptions({ examDate: inDays(5) }, facts(), TODAY, null);
    expect(close.map((o) => o.lastNewDate)).toEqual([inDays(3), inDays(1), null]);
    expect(close[2]!.newPerDay).toBe(0);
  });
});

describe('what the student reads', () => {
  const view = (p: StudyPlan, progress: DeckProgress[] = []) =>
    assessmentView({
      decks: DECKS,
      plan: p,
      progress,
      assessmentId: ASSESSMENT,
      today: TODAY,
      prefs: defaultPreferences(),
    });

  it('without a date', () => {
    const v = view(plan());
    expect(v.status).toBe('');
    expect(v.summary).toBeNull();
  });

  it('material turned off is said', () => {
    const v = view(plan({ assessments: [dated(12)] }));
    expect(v.status).toBe(
      'Faltan 12 días · quedan 100 nuevas en lo activado · 1 clase sin activar no cuenta.',
    );
  });

  it('nothing turned on: it says to turn something on', () => {
    expect(view(plan({ activations: [], assessments: [dated(12)] })).status).toMatch(
      /Activa un tema, una semana o una clase/,
    );
  });

  it('a date that passed suggests the next one', () => {
    const v = view(plan({ assessments: [dated(-3)] }));
    expect(v.status).toMatch(/ya pasó.*próxima prueba/);
    expect(v.summary).toBeNull();
    expect(v.reviewDays).toBe(false);
  });

  it('the days of the final review say so, and the review stands out', () => {
    const v = view(plan({ assessments: [dated(2)] }));
    expect(v.status).toMatch(/días de repaso final, sin tarjetas nuevas/);
    expect(v.status).toMatch(
      /Quedan 100 nuevas sin ver: si dejas menos días para repasar, siguen saliendo\./,
    );
    expect(v.reviewDays).toBe(true);
    expect(view(plan({ assessments: [dated(4)] })).reviewDays).toBe(false);
  });

  it('nothing it says is longer than the place it has', () => {
    for (const days of [-1, 0, 2, 12, 400]) {
      const assessments = [dated(days, { examDateSetAt: '2020-01-01T00:00:00Z' })];
      expect(view(plan({ assessments })).status.length).toBeLessThanOrEqual(LONGEST_STATUS.length);
    }
    expect(catchUpText({ overdue: 300, perDay: 60, days: 5 }).length).toBeLessThanOrEqual(
      LONGEST_CATCH_UP.length,
    );
  });

  it('«vas al día» only if it is true of the new cards too', () => {
    const on2 = {
      activations: [
        { deckId: L1, active: true },
        { deckId: L2, active: true },
      ],
    };
    const summary = (p: Partial<StudyPlan>, progress: DeckProgress[] = []) =>
      view(plan(p), progress).summary;
    const since = { examDateSetAt: '2020-01-01T00:00:00Z' };
    expect(
      summary({ ...on2, assessments: [dated(16, since)] }, [
        row(L1, { seen: 12, newYesterday: 12 }),
      ]),
    ).toBe('Faltan 16 días · vas al día');
    expect(summary({ ...on2, assessments: [dated(16, since)] })).toBe(
      'Faltan 16 días · ahora 13 nuevas al día',
    );
    expect(summary({ activations: [], assessments: [dated(16)] })).toBe(
      'Faltan 16 días · nada activado',
    );
    expect(summary({ assessments: [dated(2)] })).toBe('Faltan 2 días · repaso final');
    expect(summary({ assessments: [dated(2)] }, [row(L1, { seen: 5, overdue: 4 })])).toBe(
      'Faltan 2 días · 4 atrasadas',
    );
  });

  it('the pace cannot be reached today: it says so, and nobody left anything undone', () => {
    const on2 = {
      activations: [
        { deckId: L1, active: true },
        { deckId: L2, active: true },
      ],
    };
    const p = plan({ ...on2, assessments: [dated(6, { examDateSetAt: '2020-01-01T00:00:00Z' })] });
    const v = assessmentView({
      decks: DECKS,
      plan: p,
      progress: [row(L1, { seen: 5, newYesterday: 5 })],
      assessmentId: ASSESSMENT,
      today: TODAY,
      prefs: defaultPreferences(),
    });
    expect(v.rose).toBe(true);
    expect(v.status).toContain('Para llegar a la fecha, ahora son 52 al día.');
    expect(v.status).not.toContain('misma nota');
    expect(v.options.find((o) => o.finalDays === 3)!.newPerDay).toBe(52);
  });

  it('a plan to catch up only where nothing holds a due card back: not in «Modo avanzado»', () => {
    const behind = (fullAnki: boolean) =>
      assessmentView({
        decks: DECKS,
        plan: plan({ assessments: [dated(20)] }),
        progress: [row(L1, { seen: 300, overdue: 300 })],
        assessmentId: ASSESSMENT,
        today: TODAY,
        prefs: { ...defaultPreferences(), fullAnki },
      }).catchUp;
    expect(behind(false)).toEqual({ overdue: 300, perDay: 60, days: 5 });
    expect(behind(true)).toBeNull();
  });

  it('knows the last day with new cards', () => {
    expect(view(plan({ assessments: [dated(4)] })).lastNewDay).toBe(true);
    expect(view(plan({ assessments: [dated(5)] })).lastNewDay).toBe(false);
  });

  it('the summary: going fine or behind', () => {
    expect(examSummary(12, 0)).toBe('Faltan 12 días · vas al día');
    expect(examSummary(12, 40)).toBe('Faltan 12 días · 40 atrasadas');
    expect(examSummary(1, 1)).toBe('Falta 1 día · 1 atrasada');
    expect(examSummary(0, 0)).toBe('Hoy es la prueba · vas al día');
    expect(examSummary(null, 0)).toBeNull();
    expect(examSummary(-1, 0)).toBeNull();
  });

  it('a course: the nearest test ahead', () => {
    const p = plan({
      assessments: [dated(30), { ...dated(9), deckId: OTHER }, { ...dated(-2), deckId: '7' }],
    });
    expect(
      nearestExamText(
        DECKS,
        p,
        [row(OTHER_L, { overdue: 3 })],
        [ASSESSMENT, OTHER, '7'],
        TODAY,
        defaultPreferences(),
      ),
    ).toBe('B · Faltan 9 días · 3 atrasadas');
    expect(
      nearestExamText(DECKS, plan(), [], [ASSESSMENT], TODAY, defaultPreferences()),
    ).toBeNull();
  });
});

describe('what is left out of the reading', () => {
  const view = (p: StudyPlan, progress: DeckProgress[] = [], assessmentId = ASSESSMENT) =>
    assessmentView({
      decks: DECKS,
      plan: p,
      progress,
      assessmentId,
      today: TODAY,
      prefs: defaultPreferences(),
    });

  it('an assessment that is not in the tree has no facts, and no pace to compute', () => {
    expect(assessmentFacts(DECKS, plan(), [], 'missing')).toEqual(
      facts({
        newLeft: 0,
        anyOn: false,
      }),
    );
  });

  it('a pace compared with a baseline of no days is always a rise', () => {
    const setting = { finalReviewDays: 3 };
    const pace = { kind: 'computed' as const, newPerDay: 5, daysLeft: 2 };
    expect(paceRose(pace, setting, facts({ newLeft: 10 }), TODAY - 2, TODAY)).toBe(true);
  });

  it('with everything already seen it says so, and counts what is turned off', () => {
    const f = [row(L1, { seen: 100 })];
    const done = view(plan({ assessments: [dated(12)] }), f);
    expect(done.pace.kind).toBe('finished');
    expect(done.status).toBe(
      'Faltan 12 días · ya viste todo lo activado · 1 clase sin activar no cuenta.',
    );
  });

  it('with one new card left it says «nueva», not «nuevas»', () => {
    const v = view(plan({ assessments: [dated(2)] }), [row(L1, { seen: 99 })]);
    expect(v.status).toMatch(/Quedan 1 nueva sin ver/);
  });

  it('with nothing new left in the final review it does not talk about new cards', () => {
    const v = view(plan({ assessments: [dated(2)] }), [row(L1, { seen: 100 })]);
    expect(v.status).toBe('Faltan 2 días: son días de repaso final, sin tarjetas nuevas.');
  });

  it('on the day of the test it says no new cards come', () => {
    expect(view(plan({ assessments: [dated(0)] }), [row(L1, { seen: 100 })]).status).toBe(
      'Hoy es la prueba: no salen tarjetas nuevas.',
    );
  });

  it('if no shorter review would leave new cards, it does not suggest one', () => {
    const v = view(plan({ assessments: [dated(2, { finalReviewDays: 1 })] }));
    expect(v.status).not.toMatch(/si dejas menos días/);
  });

  it('says how many units are left out in the singular and the plural, as weeks or as lectures', () => {
    const status = (units: string[], active: string[]) => {
      const decks = [
        { id: 'a', name: 'R::S::C::A', ownCards: 0 },
        ...units.map((u, i) => ({ id: `u${i}`, name: `R::S::C::A::${u}`, ownCards: 10 })),
      ];
      return assessmentView({
        decks,
        plan: {
          ...EMPTY_PLAN,
          activations: active.map((deckId) => ({ deckId, active: true })),
          assessments: [{ deckId: 'a', newPerDay: 10, examDate: inDays(30) }],
        },
        progress: [],
        assessmentId: 'a',
        today: TODAY,
        prefs: defaultPreferences(),
      }).status;
    };
    expect(status(['S1 - A', 'S2 - B'], ['u0'])).toMatch(/1 semana sin activar no cuenta\.$/);
    expect(status(['S1 - A', 'S2 - B', 'S3 - C'], ['u0'])).toMatch(
      /2 semanas sin activar no cuentan\.$/,
    );
    expect(status(['A', 'B', 'C'], ['u0'])).toMatch(/2 clases sin activar no cuentan\.$/);
  });

  it('the nearest exam ignores assessments that are not in the list and the ones already past', () => {
    const p = plan({
      assessments: [
        { ...dated(5), deckId: 'unlisted' },
        { ...dated(-1), deckId: ASSESSMENT },
        { ...dated(20), deckId: OTHER },
        { ...dated(7), deckId: ASSESSMENT, examDate: null },
      ],
    });
    expect(nearestExamText(DECKS, p, [], [ASSESSMENT, OTHER], TODAY, defaultPreferences())).toBe(
      'B · Faltan 20 días · nada activado',
    );
  });

  it('on a tie the first assessment of the list is the nearest', () => {
    const p = plan({ assessments: [dated(9), { ...dated(9), deckId: OTHER }] });
    expect(nearestExamText(DECKS, p, [], [ASSESSMENT, OTHER], TODAY, defaultPreferences())).toMatch(
      /^A · /,
    );
  });
});

describe('a computed pace once the day’s new cards are answered', () => {
  it('keeps saying the number of the day and that everything active was seen', () => {
    const decks = [
      { id: 'a', name: 'R::S::C::A', ownCards: 0 },
      { id: 'u', name: 'R::S::C::A::U', ownCards: 40 },
    ];
    const v = assessmentView({
      decks,
      plan: {
        ...EMPTY_PLAN,
        activations: [{ deckId: 'u', active: true }],
        assessments: [{ deckId: 'a', newPerDay: 10, examDate: inDays(23) }],
      },
      progress: [row('u', { seen: 40, newToday: 8 })],
      assessmentId: 'a',
      today: TODAY,
      prefs: defaultPreferences(),
    });
    expect(v.pace).toMatchObject({ kind: 'computed', newPerDay: 1 });
    expect(v.status).toBe('Faltan 23 días · ya viste todo lo activado.');
  });
});
