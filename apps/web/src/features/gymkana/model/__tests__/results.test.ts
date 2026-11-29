// What the «Resultados» tab counts: the totals of the rounds, by priority and by region with today's stations, the
// stations missed most, the student's own corrections of the last round and what was read only in part.
import { describe, expect, it } from 'vitest';
import { answer, startRound, toggle } from '@qv/gymkana';
import type { PastAnswer, PastRound } from '@qv/schema/user';
import { GYM_DECK, GYM_INDEX } from '../../../../test/fixtures/gymkana';
import { HARDEST, percent } from '../../../quiz/model/tallies';
import { gymkanaResults } from '../results';
import { gymkanaStations } from '../stations';
import type { GymkanaStations } from '../stations';

const data = gymkanaStations(GYM_INDEX, new Set([GYM_DECK]), GYM_DECK);
const LIMITS = { rounds: 50, answers: 50 };

const round = (id: string, over: Partial<PastRound> = {}): PastRound => ({
  id,
  origin: 'cover',
  questionCount: 3,
  answered: 2,
  correct: 1,
  status: 'finished',
  startedAt: '2026-11-02T10:00:00.000Z',
  finishedAt: '2026-11-02T10:05:00.000Z',
  ...over,
});
const given = (roundId: string, position: number, questionId: string, correct: boolean) =>
  ({
    roundId,
    questionId,
    position,
    correct,
    answeredAt: '2026-11-02T10:01:00.000Z',
    questionVersion: null,
  }) satisfies PastAnswer;

describe('gymkanaResults', () => {
  it('counts the rounds, and by priority, by region and station with the stations of today', () => {
    const r = gymkanaResults(
      {
        rounds: [round('b', { status: 'active', answered: 1, correct: 0 }), round('a')],
        answers: [
          given('b', 0, 'T-PR-G2-3', false),
          given('a', 0, 'T-PR-G2-1', true),
          given('a', 1, 'T-PR-G2-3', false),
          // A station that is not there any more counts only in its round.
          given('a', 2, 'T-PR-G2-9', true),
        ],
      },
      data,
      null,
      LIMITS,
    );
    expect(r.finished).toBe(1);
    expect(r.totals).toEqual({ answered: 3, right: 1 });
    expect(r.byPriority).toEqual([
      { priority: 1, answered: 1, right: 1 },
      { priority: 3, answered: 2, right: 0 },
    ]);
    expect(r.byRegion).toEqual([
      { tag: 'orbita', label: 'Órbita', answered: 1, right: 1 },
      { tag: 'cuello', label: 'Cuello', answered: 2, right: 0 },
    ]);
    expect(r.hardest.map((h) => [h.station.name, h.wrong, h.answered])).toEqual([
      ['Glándula parótida', 2, 2],
    ]);
    expect(r.partial).toBeNull();
  });

  it('the last round as the student left it: a verdict turned around counts as turned', () => {
    let current = startRound({
      id: 'c',
      now: new Date(),
      stations: ['gym-1:0', 'gym-2:0', 'gym-3:0'],
      count: 0,
      seconds: 0,
      correction: 'end',
      origin: 'cover',
      random: () => 0.999,
    });
    const at = { text: 'x', score: 0, timedOut: false, now: new Date() };
    current = answer(current, { ...at, correct: false });
    current = answer(current, { ...at, correct: false });
    current = toggle(current, 0);
    const r = gymkanaResults(
      {
        rounds: [round('c', { status: 'active', correct: 0 })],
        // The third has no verdict in the round (a save that came before it was read back).
        answers: [
          given('c', 0, 'T-PR-G2-1', false),
          given('c', 1, 'T-PR-G2-2', false),
          given('c', 2, 'T-PR-G2-3', true),
        ],
      },
      data,
      current,
      LIMITS,
    );
    expect(r.totals).toEqual({ answered: 2, right: 1 });
    expect(r.rounds[0]).toMatchObject({ answered: 2, correct: 1 });
    expect(r.byPriority[0]).toEqual({ priority: 1, answered: 2, right: 1 });
    expect(r.hardest.map((h) => h.station.name)).toEqual(['Arteria carótida interna']);
  });

  it('the hardest: most misses first, then the larger share, then by name; at most ten', () => {
    const stations = Array.from({ length: 14 }, (_, i) => ({
      ...data.stations[0]!,
      key: `s${i}:0`,
      code: `S-${i}`,
      name: `Estación ${String.fromCharCode(65 + (i % 3))}${i}`,
      region: null,
      priority: null,
    }));
    const many: GymkanaStations = { places: { regions: [], sources: [] }, stations };
    const answers = [
      given('a', 0, 'S-0', false),
      given('a', 1, 'S-0', true),
      given('a', 2, 'S-1', false),
      given('a', 3, 'S-2', false),
      given('a', 4, 'S-2', false),
      ...stations.slice(3).map((s, i) => given('a', 5 + i, s.code, false)),
    ];
    const r = gymkanaResults({ rounds: [round('a')], answers }, many, null, LIMITS);
    expect(r.hardest).toHaveLength(HARDEST);
    expect(r.hardest.slice(0, 3).map((h) => h.station.code)).toEqual(['S-2', 'S-12', 'S-3']);
    expect(r.hardest.map((h) => h.station.code)).not.toContain('S-0');
    expect(r.byPriority).toEqual([]);
    expect(r.byRegion).toEqual([]);
  });

  it('says what it read only in part, and counts no answer of a round it did not read', () => {
    const history = {
      rounds: [round('a', { answered: 1, correct: 1 })],
      // Round «z» is older than the rounds read: its answer is in no total, so it counts nowhere.
      answers: [given('a', 0, 'T-PR-G2-1', true), given('z', 0, 'T-PR-G2-3', false)],
    };
    const both = gymkanaResults(history, data, null, { rounds: 1, answers: 2 });
    expect(both.partial).toEqual({ rounds: 1, answers: 2 });
    expect(both.byPriority).toEqual([
      { priority: 1, answered: 1, right: 1 },
      { priority: 3, answered: 0, right: 0 },
    ]);
    expect(both.hardest).toEqual([]);
    expect(gymkanaResults(history, data, null, { rounds: 5, answers: 2 }).partial).toEqual({
      rounds: null,
      answers: 2,
    });
    expect(gymkanaResults(history, data, null, { rounds: 1, answers: 5 }).partial).toEqual({
      rounds: 1,
      answers: null,
    });
    expect(gymkanaResults(history, data, null, LIMITS).partial).toBeNull();
  });

  it('matches the last round’s verdicts by station, also when it lost one the gymkana no longer has', () => {
    // Saved with three stations; restored without the first, the other two moved up a place.
    const current = startRound({
      id: 'c',
      now: new Date(),
      stations: ['gym-2:0', 'gym-3:0'],
      count: 0,
      seconds: 0,
      correction: 'end',
      origin: 'cover',
      random: () => 0.999,
    });
    const at = { text: 'x', score: 0, timedOut: false, now: new Date() };
    let restored = answer(current, { ...at, correct: false });
    restored = answer(restored, { ...at, correct: false });
    restored = toggle(restored, 1);
    const r = gymkanaResults(
      {
        rounds: [round('c', { status: 'active', answered: 3, correct: 1 })],
        answers: [
          given('c', 0, 'T-PR-G2-9', true),
          given('c', 1, 'T-PR-G2-2', false),
          given('c', 2, 'T-PR-G2-3', false),
        ],
      },
      data,
      restored,
      LIMITS,
    );
    expect(r.hardest.map((h) => h.station.name)).toEqual(['Arteria carótida interna']);
    expect(r.byPriority).toEqual([
      { priority: 1, answered: 1, right: 0 },
      { priority: 3, answered: 1, right: 1 },
    ]);
  });
});

describe('percent', () => {
  it('rounds the share of right answers as the site does: 100 only with all, 0 only with none', () => {
    expect(percent({ answered: 3, right: 2 })).toBe(67);
    expect(percent({ answered: 200, right: 199 })).toBe(99);
    expect(percent({ answered: 200, right: 1 })).toBe(1);
    expect(percent({ answered: 2, right: 2 })).toBe(100);
    expect(percent({ answered: 0, right: 0 })).toBe(0);
  });
});
