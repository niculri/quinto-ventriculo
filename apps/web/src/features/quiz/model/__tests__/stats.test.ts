// Tests of a section's statistics: first attempts by group and week with the versions that count, the ones not seen,
// the ones missed most (only answers of the rounds read, to the answer of today) and what was read in part.
import { describe, expect, it } from 'vitest';
import type { QuizSectionDetail } from '@qv/schema';
import type { PastAnswer, PastRound, QuestionStatus } from '@qv/schema/user';
import { ESSAY_DETAIL } from '../../../../test/fixtures/quiz';
import { WEEKS_DETAIL, WEEKS_SECTION } from '../../../../test/fixtures/quizWeeks';
import { quizStats } from '../stats';

const LIMITS = { rounds: 50, answers: 50 };

const status = (questionId: string, firstCorrect: boolean, version: number | null = 1) =>
  ({
    questionId,
    version,
    attempts: 1,
    firstCorrect,
    lastCorrect: firstCorrect,
    everWrong: !firstCorrect,
  }) satisfies QuestionStatus;

const round = (id: string, status: PastRound['status'] = 'finished'): PastRound => ({
  id,
  origin: 'cover',
  questionCount: 4,
  answered: 4,
  correct: 2,
  status,
  startedAt: '2026-11-20T10:00:00.000Z',
  finishedAt: status === 'finished' ? '2026-11-20T10:05:00.000Z' : null,
});

const given = (
  roundId: string,
  questionId: string,
  correct: boolean,
  questionVersion: number | null = 1,
): PastAnswer => ({
  roundId,
  questionId,
  position: 0,
  correct,
  answeredAt: '2026-11-20T10:01:00.000Z',
  questionVersion,
});

/** The fixture with `b2`'s answer changed in its version 2. */
const changed: QuizSectionDetail = {
  ...WEEKS_DETAIL,
  groups: WEEKS_DETAIL.groups.map((g) => ({
    ...g,
    questions: g.questions.map((q) => (q.id === 'b2' ? { ...q, version: 2, answerVersion: 2 } : q)),
  })),
};

describe('quizStats', () => {
  it('counts the first attempt of each question, by group and by week, and lists the ones not seen', () => {
    const s = quizStats({
      detail: changed,
      units: WEEKS_SECTION.units,
      statuses: [
        status('a1', true),
        status('a3', false),
        status('b1', true, null),
        // Answered to the old answer only: as if never seen.
        status('b2', true, 1),
        status('gone', true),
      ],
      history: { rounds: [round('r2', 'active'), round('r1')], answers: [] },
      limits: LIMITS,
    });
    expect(s.finished).toBe(1);
    expect(s.first).toEqual({ answered: 3, right: 2 });
    expect(s.total).toBe(8);
    expect(s.unseen).toEqual(['a2', 'a4', 'b2', 'b3', 'b4']);
    expect(s.byGroup).toEqual([
      { id: 'c25', name: 'Certamen <b>2025</b>', tally: { answered: 2, right: 1 } },
      { id: 'c24', name: 'Certamen 2024', tally: { answered: 1, right: 1 } },
    ]);
    expect(s.byUnit).toEqual([
      { id: 's09', name: 'S9 · Cuello', tally: { answered: 2, right: 2 } },
      { id: 's10', name: 'S10 · Hombro', tally: { answered: 1, right: 0 } },
      { id: 's11', name: 'S11 · Codo', tally: { answered: 0, right: 0 } },
    ]);
    expect(s.rounds.map((r) => r.id)).toEqual(['r2', 'r1']);
    expect(s.partial).toBeNull();
  });

  it('without weeks, none', () => {
    const s = quizStats({
      detail: WEEKS_DETAIL,
      units: undefined,
      statuses: [],
      history: { rounds: [], answers: [] },
      limits: LIMITS,
    });
    expect(s.byUnit).toEqual([]);
    expect(s.first).toEqual({ answered: 0, right: 0 });
  });

  it('the ones missed most: every answer of the rounds read to the answer of today, ties in the order of the test', () => {
    const s = quizStats({
      detail: changed,
      units: WEEKS_SECTION.units,
      statuses: [],
      history: {
        rounds: [round('r1')],
        answers: [
          given('r1', 'b1', false),
          given('r1', 'a4', false),
          given('r1', 'a4', true),
          given('r1', 'a2', false, null),
          given('r1', 'a2', false),
          // To the old answer of b2, of a round not read, to a question gone, and right: none counts.
          given('r1', 'b2', false, 1),
          given('r0', 'a3', false),
          given('r1', 'gone', false),
          given('r1', 'a1', true),
        ],
      },
      limits: { rounds: 1, answers: 9 },
    });
    expect(s.hardest.map((h) => [h.entry.question.id, h.wrong, h.answered])).toEqual([
      ['a2', 2, 2],
      ['b1', 1, 1],
      ['a4', 1, 2],
    ]);
    expect(s.partial).toEqual({ rounds: 1, answers: 9 });
  });

  it('the essays: the mean share of their points in the answers that count, and none without essays answered', () => {
    const essay = (questionId: string, score: number, roundId = 'r1'): PastAnswer => ({
      ...given(roundId, questionId, score > 0.5),
      score,
    });
    const s = (answers: PastAnswer[]) =>
      quizStats({
        detail: ESSAY_DETAIL,
        units: undefined,
        statuses: [],
        history: { rounds: [round('r1')], answers },
        limits: LIMITS,
      }).essays;
    // 0.75 of 1.5 is 50 %, 1 of 1 is 100 %; the answer of a round not read and the choice question do not count.
    expect(
      s([essay('E-01', 0.75), essay('E-02', 1), essay('E-02', 0, 'r9'), given('r1', 'C-01', true)]),
    ).toEqual({ answers: 2, percent: 75 });
    expect(s([given('r1', 'C-01', true)])).toBeNull();
    expect(s([{ ...given('r1', 'E-01', false) }])).toBeNull();
  });
});
