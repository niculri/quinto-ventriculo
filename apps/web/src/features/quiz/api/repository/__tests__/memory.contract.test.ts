// The in-memory practice test repository against the users database: the same saves on both, the SQL through the
// Supabase adapter, and what each one reads back compared after the adapter's translation.
import { createClient } from '@supabase/supabase-js';
import type { Database } from '@qv/db-types/users';
import { createDatabase } from '@qv/db/testing';
import { fakeSupabase, signIn } from '@qv/db/postgrest';
import { OpenRound, QuestionStatus, QuizHistory, SavedQuiz } from '@qv/schema/user';
import { beforeAll, describe, expect, it } from 'vitest';
import { DATABASE_TIMEOUT, onBoth } from '../../../../../test/contract';
import { localQuizRepository } from '../memory';
import { OPEN_ROUNDS } from '../model';
import type { AnswerInfo, QuizStep, RoundInfo } from '../model';
import type { QuizRepository } from '../port';
import { supabaseQuizRepository } from '../supabase';

type PGlite = Awaited<ReturnType<typeof createDatabase>>;
let db: PGlite;
let n = 0;

beforeAll(async () => {
  db = await createDatabase('users');
}, DATABASE_TIMEOUT);

async function pair() {
  const me = await signIn(db, `alumno${++n}@ug.uchile.cl`);
  const rest = fakeSupabase(db, () => me);
  return {
    sql: supabaseQuizRepository(createClient<Database>(rest.url, rest.key, rest.options)),
    memory: localQuizRepository(null),
  };
}

const id = (i: number) => `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`;
const info = (i: number, over: Partial<RoundInfo> = {}): RoundInfo => ({
  id: id(i),
  origin: 'cover',
  questionCount: 10,
  shuffled: false,
  shuffleOptions: true,
  startedAt: '2026-03-10T10:00:00.000Z',
  finished: false,
  ...over,
});
const answer = (i: number, position: number, answeredAt: string): AnswerInfo => ({
  roundId: id(i),
  questionId: `p${position}`,
  position,
  chosen: 1,
  correct: position % 2 === 0,
  answeredAt,
});
const pause = () => new Promise((r) => setTimeout(r, 5));
/** A save, a little after the one before: the database's moments are those of each save. */
const save = (step: QuizStep) => async (r: QuizRepository) => {
  await pause();
  return r.save(step);
};
const read = (quizIds: string[]) => async (r: QuizRepository) => ({
  open: await r.openRounds(),
  ...Object.fromEntries(await Promise.all(quizIds.map(async (q) => [q, await r.load(q)] as const))),
});

describe('practice tests', () => {
  it('a round, its answers (once each), its end, and a section discarded or replaced', async () => {
    const { sql, memory } = await pair();
    const got = await onBoth(sql, memory, [
      read(['a']),
      save({
        quizId: 'a',
        sectionId: 's',
        preferences: { groups: ['01'] },
        round: { id: id(1) },
        roundInfo: info(1),
      }),
      save({
        quizId: 'a',
        sectionId: 's',
        round: { id: id(1), at: 1 },
        answer: answer(1, 0, '2026-03-10T10:01:00.000Z'),
      }),
      save({
        quizId: 'a',
        sectionId: 's',
        round: { id: id(1), at: 2 },
        answer: answer(1, 0, '2026-03-10T10:02:00.000Z'),
      }),
      save({
        quizId: 'a',
        sectionId: 's',
        round: { id: id(1), at: 3 },
        answer: answer(1, 1, '2026-03-10T10:03:00.000Z'),
      }),
      read(['a']),
      // Another section: a round that ends; then a new one, never answered.
      save({
        quizId: 'a',
        sectionId: 't',
        round: { id: id(2) },
        roundInfo: info(2),
        answer: answer(2, 0, '2026-03-10T10:04:00.000Z'),
      }),
      save({
        quizId: 'a',
        sectionId: 't',
        round: { id: id(2) },
        roundInfo: info(2, { finished: true }),
      }),
      save({ quizId: 'a', sectionId: 't', round: { id: id(3) }, roundInfo: info(3) }),
      read(['a']),
      // «Descartar»: the section without a round, its preferences kept; a round that is not an object is none.
      save({ quizId: 'a', sectionId: 's', round: null }),
      save({ quizId: 'b', sectionId: 's', preferences: {}, round: 'no es una ronda' }),
      save({ quizId: 'b', sectionId: 'u', preferences: { x: 1 }, round: [id(9)] }),
      read(['a', 'b']),
    ]);
    expect(got.memory).toEqual(got.sql);
    for (const side of [got.raw.sql, got.raw.memory]) {
      for (const step of [0, 5, 9, 13] as const) {
        const { open, ...quizzes } = side[step] as { open: unknown[] };
        expect(OpenRound.array().parse(open)).toBeTruthy();
        for (const q of Object.values(quizzes)) expect(SavedQuiz.parse(q)).toBeTruthy();
      }
    }
  });

  it(`«Seguir»: at most ${OPEN_ROUNDS}, the last saved first, whatever moment each answer says`, async () => {
    const { sql, memory } = await pair();
    const steps = [];
    for (let i = 0; i < OPEN_ROUNDS + 2; i++) {
      // The later saves bring the earlier moments (a phone that was offline, a wrong clock).
      const at = `2026-03-10T11:0${OPEN_ROUNDS + 2 - i}:00.000Z`;
      steps.push(
        save({
          quizId: `q${i}`,
          sectionId: 's',
          round: { id: id(10 + i) },
          roundInfo: info(10 + i),
          answer: answer(10 + i, 0, at),
        }),
      );
    }
    // An answer to the first round, now: it goes first.
    steps.push(
      save({
        quizId: 'q0',
        sectionId: 's',
        round: { id: id(10) },
        answer: answer(10, 1, '2026-03-10T09:00:00.000Z'),
      }),
    );
    const got = await onBoth(sql, memory, [...steps, (r) => r.openRounds()]);
    expect(got.memory).toEqual(got.sql);
    const open = got.raw.sql.at(-1) as { quizId: string }[];
    expect(open.map((r) => r.quizId)).toEqual(['q0', 'q6', 'q5', 'q4', 'q3']);
  });

  it('a section’s history: its rounds with an answer and its answers, the latest first, ties in a fixed order', async () => {
    const { sql, memory } = await pair();
    const at = (m: number) => `2026-03-10T10:${String(m).padStart(2, '0')}:00.000Z`;
    const step = (round: number, extra: Partial<QuizStep>) =>
      save({ quizId: 'g', sectionId: 'write', round: { id: id(round) }, ...extra });
    const got = await onBoth(sql, memory, [
      (r) => r.history('g', 'write'),
      // Two rounds started at the same moment; the later one first in the list, as its id says.
      step(21, { roundInfo: info(21), answer: answer(21, 0, at(1)) }),
      // With the version of its question, which the history gives back (null without one).
      step(21, { answer: { ...answer(21, 1, at(2)), questionVersion: 3 } }),
      step(21, { answer: answer(21, 2, at(2)) }),
      step(21, { roundInfo: info(21, { finished: true }) }),
      step(20, { roundInfo: info(20), answer: answer(20, 0, at(2)) }),
      // Started later and never answered (it replaces round 20): not in the history; nor another section or test.
      step(22, { roundInfo: info(22, { startedAt: at(30) }) }),
      save({
        quizId: 'g',
        sectionId: 'other',
        round: null,
        roundInfo: info(23),
        answer: answer(23, 0, at(5)),
      }),
      save({
        quizId: 'h',
        sectionId: 'write',
        round: null,
        roundInfo: info(24),
        answer: answer(24, 0, at(6)),
      }),
      (r) => r.history('g', 'write'),
    ]);
    expect(got.memory).toEqual(got.sql);
    const last = QuizHistory.parse(got.raw.sql.at(-1));
    expect(last.rounds.map((r) => [r.id, r.answered, r.correct, r.status])).toEqual([
      [id(20), 1, 1, 'abandoned'],
      [id(21), 3, 2, 'finished'],
    ]);
    expect(last.answers.map((a) => [a.roundId, a.position, a.questionVersion])).toEqual([
      [id(20), 0, null],
      [id(21), 1, 3],
      [id(21), 2, null],
      [id(21), 0, null],
    ]);
    expect(QuizHistory.parse(got.raw.memory[0])).toEqual({ rounds: [], answers: [] });
  });

  it('a gymkana’s verdict turned around changes its answer; a test’s, another station’s, section’s or gymkana’s never', async () => {
    const { sql, memory } = await pair();
    const at = '2026-03-10T10:01:00.000Z';
    const turned = (quizId: string, sectionId: string, round: number, questionId = 'p0') =>
      save({
        quizId,
        sectionId,
        round: { id: id(round) },
        roundInfo: info(round),
        answer: { ...answer(round, 0, at), questionId, correct: false },
      });
    const sent = (quizId: string, sectionId: string, round: number) =>
      save({
        quizId,
        sectionId,
        round: { id: id(round) },
        roundInfo: info(round),
        answer: answer(round, 0, at),
      });
    const got = await onBoth(sql, memory, [
      sent('gymkana-32', 'write', 30),
      turned('gymkana-32', 'write', 30),
      sent('gymkana-32', 'write', 31),
      turned('gymkana-32', 'write', 31, 'p9'),
      sent('gymkana-32', 'other', 32),
      turned('gymkana-32', 'other', 32),
      sent('g', 'write', 33),
      turned('g', 'write', 33),
      turned('gymkana-32', 'write', 33),
      turned('gymkana-33', 'write', 31),
      turned('gymkana-32', 'cover', 31),
      (r) => r.history('gymkana-32', 'write'),
      (r) => r.history('gymkana-32', 'other'),
      (r) => r.history('g', 'write'),
    ]);
    expect(got.memory).toEqual(got.sql);
    const [gymkana, other, test] = got.raw.sql.slice(-3).map((h) => QuizHistory.parse(h));
    expect(gymkana!.rounds.map((r) => [r.id, r.correct])).toEqual([
      [id(30), 0],
      [id(31), 1],
    ]);
    expect(gymkana!.answers.map((a) => [a.roundId, a.questionId, a.correct])).toEqual([
      [id(30), 'p0', false],
      [id(31), 'p0', true],
    ]);
    expect(other!.answers.map((a) => a.correct)).toEqual([true]);
    expect(test!.answers.map((a) => a.correct)).toEqual([true]);
  });

  it('a batch of answers in one step: a test keeps the first of each, a gymkana’s verdict the last', async () => {
    const { sql, memory } = await pair();
    const at = (m: number) => `2026-03-10T10:${String(m).padStart(2, '0')}:00.000Z`;
    const got = await onBoth(sql, memory, [
      save({
        quizId: 'b',
        sectionId: 's',
        round: { id: id(40) },
        roundInfo: info(40),
        answer: answer(40, 0, at(1)),
        answers: [
          answer(40, 1, at(2)),
          answer(40, 2, at(3)),
          { ...answer(40, 1, at(4)), chosen: 0 },
        ],
      }),
      save({
        quizId: 'gymkana-41',
        sectionId: 'write',
        round: { id: id(41) },
        roundInfo: info(41),
        answers: [
          answer(41, 0, at(1)),
          { ...answer(41, 0, at(1)), correct: false },
          answer(41, 1, at(2)),
        ],
      }),
      (r) => r.history('b', 's'),
      (r) => r.history('gymkana-41', 'write'),
      read(['b']),
    ]);
    expect(got.memory).toEqual(got.sql);
    const [test, gymkana] = got.raw.sql.slice(-3, -1).map((h) => QuizHistory.parse(h));
    expect(test!.rounds.map((r) => [r.answered, r.correct])).toEqual([[3, 2]]);
    expect(test!.answers.map((a) => [a.position, a.answeredAt])).toEqual([
      [2, at(3)],
      [1, at(2)],
      [0, at(1)],
    ]);
    expect(gymkana!.answers.map((a) => [a.position, a.correct])).toEqual([
      [1, false],
      [0, false],
    ]);
  });

  it('a round restored with a new id takes the answers it kept to their new places; nothing else moves', async () => {
    const { sql, memory } = await pair();
    const at = (m: number) => `2026-03-10T10:0${m}:00.000Z`;
    const old = { id: id(40), queue: ['p0', 'p1', 'p2', 'p3'] };
    const restored = { id: id(41), queue: ['p0', 'p2', 'p3'] };
    const given = (position: number) =>
      save({
        quizId: 'm',
        sectionId: 's',
        round: old,
        roundInfo: info(40),
        answer: answer(40, position, at(position)),
      });
    const move = (positions: [number, number][], round: unknown = restored) =>
      save({
        quizId: 'm',
        sectionId: 's',
        round,
        roundInfo: info(41),
        moved: { fromRound: id(40), positions },
      });
    const got = await onBoth(sql, memory, [
      // Another test's answer, at the same place.
      save({
        quizId: 'n',
        sectionId: 's',
        round: null,
        roundInfo: info(44),
        answer: answer(44, 0, at(0)),
      }),
      given(0),
      given(1),
      given(2),
      // The same round, no round, no round's info, a round without its queue, not the same question at that place,
      // a round whose id is not its info's: nothing moves.
      save({
        quizId: 'm',
        sectionId: 's',
        round: old,
        roundInfo: info(40),
        moved: { fromRound: id(40), positions: [[2, 1]] },
      }),
      move([[0, 0]], null),
      save({
        quizId: 'm',
        sectionId: 's',
        round: restored,
        moved: { fromRound: id(40), positions: [[0, 0]] },
      }),
      move([[0, 0]], { id: id(41) }),
      move([[0, 1]]),
      save({
        quizId: 'm',
        sectionId: 's',
        round: restored,
        roundInfo: info(42),
        moved: { fromRound: id(40), positions: [[0, 0]] },
      }),
      // p2 already answered in the new round: it stays where it was.
      save({
        quizId: 'm',
        sectionId: 's',
        round: restored,
        roundInfo: info(41),
        answer: { ...answer(41, 1, at(5)), questionId: 'p2' },
      }),
      move([
        [0, 0],
        [2, 1],
      ]),
      move([[0, 0]]),
      (r) => r.history('m', 's'),
      (r) => r.questionStatus('m'),
    ]);
    expect(got.memory).toEqual(got.sql);
    const history = QuizHistory.parse(got.raw.sql.at(-2));
    // The round of the step whose round was not its info's has no answer: not in the history.
    expect(history.rounds.map((r) => [r.id, r.answered])).toEqual([
      [id(40), 2],
      [id(41), 2],
    ]);
    expect(history.answers.map((a) => [a.roundId, a.position, a.questionId])).toEqual([
      [id(41), 1, 'p2'],
      [id(40), 2, 'p2'],
      [id(40), 1, 'p1'],
      [id(41), 0, 'p0'],
    ]);
  });

  it('a round finished meanwhile keeps its answers when another restores it with a new id', async () => {
    const { sql, memory } = await pair();
    const old = { id: id(50), queue: ['p0', 'p1'] };
    const got = await onBoth(sql, memory, [
      save({
        quizId: 'm',
        sectionId: 's',
        round: old,
        roundInfo: info(50),
        answer: answer(50, 0, '2026-03-10T10:00:00.000Z'),
      }),
      save({ quizId: 'm', sectionId: 's', round: old, roundInfo: info(50, { finished: true }) }),
      save({
        quizId: 'm',
        sectionId: 's',
        round: { id: id(51), queue: ['p0'] },
        roundInfo: info(51),
        moved: { fromRound: id(50), positions: [[0, 0]] },
      }),
      (r) => r.history('m', 's'),
    ]);
    expect(got.memory).toEqual(got.sql);
    const history = QuizHistory.parse(got.raw.sql.at(-1));
    expect(history.rounds.map((r) => [r.id, r.answered, r.status])).toEqual([
      [id(50), 1, 'finished'],
    ]);
  });

  it('the state of a test’s questions: per question and version, first and last by the moment, only of that test', async () => {
    const { sql, memory } = await pair();
    const at = (m: number) => `2026-03-10T12:${String(m).padStart(2, '0')}:00.000Z`;
    const given = (round: number, questionId: string, correct: boolean, m: number, v?: number) =>
      save({
        quizId: 'st',
        sectionId: 's',
        round: { id: id(round) },
        roundInfo: info(round),
        answer: {
          roundId: id(round),
          questionId,
          position: 0,
          chosen: correct ? 0 : 1,
          correct,
          answeredAt: at(m),
          ...(v ? { questionVersion: v } : {}),
        },
      });
    const got = await onBoth(sql, memory, [
      (r) => r.questionStatus('st'),
      // Saved out of order: the moment of each answer decides which is first.
      given(31, 'q-2', true, 5, 2),
      given(32, 'q-2', false, 1, 2),
      given(33, 'q-10', true, 2),
      given(34, 'q-2', true, 3, 3),
      save({
        quizId: 'otro',
        sectionId: 's',
        round: null,
        roundInfo: info(35),
        answer: answer(35, 0, at(4)),
      }),
      (r) => r.questionStatus('st'),
    ]);
    expect(got.memory).toEqual(got.sql);
    expect(got.raw.sql[0]).toEqual([]);
    expect(got.raw.sql.at(-1)).toEqual([
      {
        questionId: 'q-10',
        version: null,
        attempts: 1,
        firstCorrect: true,
        lastCorrect: true,
        everWrong: false,
      },
      {
        questionId: 'q-2',
        version: 2,
        attempts: 2,
        firstCorrect: false,
        lastCorrect: true,
        everWrong: true,
      },
      {
        questionId: 'q-2',
        version: 3,
        attempts: 1,
        firstCorrect: true,
        lastCorrect: true,
        everWrong: false,
      },
    ]);
  });

  it('the state of a question answered twice at the same moment: by round, then by position; a version after none', async () => {
    const { sql, memory } = await pair();
    const at = '2026-03-10T13:00:00.000Z';
    const given = (
      round: number,
      questionId: string,
      position: number,
      correct: boolean,
      v?: number,
    ) =>
      save({
        quizId: 'tie',
        sectionId: 's',
        round: { id: id(round) },
        roundInfo: info(round),
        answer: {
          roundId: id(round),
          questionId,
          position,
          chosen: correct ? 0 : 1,
          correct,
          answeredAt: at,
          ...(v ? { questionVersion: v } : {}),
        },
      });
    const got = await onBoth(sql, memory, [
      // The same round, the same moment: the earlier position is the first attempt.
      given(41, 'q-a', 1, true),
      given(41, 'q-a', 0, false),
      // Two rounds at the same moment: the round's id decides.
      given(43, 'q-b', 0, true),
      given(42, 'q-b', 0, false),
      // The same question with and without a version, saved in either order.
      given(44, 'q-c', 0, true, 2),
      given(45, 'q-c', 0, false),
      given(46, 'q-d', 0, false),
      given(47, 'q-d', 0, true, 2),
      (r) => r.questionStatus('tie'),
    ]);
    expect(got.memory).toEqual(got.sql);
    expect(
      QuestionStatus.array()
        .parse(got.raw.sql.at(-1))
        .map((q) => [q.questionId, q.version, q.attempts, q.firstCorrect, q.lastCorrect]),
    ).toEqual([
      ['q-a', null, 2, false, true],
      ['q-b', null, 2, false, true],
      ['q-c', null, 1, false, false],
      ['q-c', 2, 1, true, true],
      ['q-d', null, 1, false, false],
      ['q-d', 2, 1, true, true],
    ]);
  });
});
