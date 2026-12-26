// A practice test round restored with a new id takes the answers of the round it was, each to its new place, and
// both rounds count again; before the migration `moved` is ignored without an error.
import type { PGlite } from '@electric-sql/pglite';
import { beforeEach, describe, expect, it } from 'vitest';
import { asUser, closeAfterEachTest, createDatabase } from '../pglite';

const MIGRATION = '20261212000000_quiz_round_moves.sql';
const ANA = { sub: '00000000-0000-4000-8000-0000000000a4', email: 'ana@ug.uchile.cl' };
const BETO = { sub: '00000000-0000-4000-8000-0000000000b4', email: 'beto@ug.uchile.cl' };
const OLD = '11111111-1111-4111-8111-111111111114';
const NEW = '22222222-2222-4222-8222-222222222224';
const WHERE = { quizId: 'practica-biocel', sectionId: 'pautas' };

closeAfterEachTest();

let db: PGlite;

async function databaseWith(until?: string) {
  db = until ? await createDatabase('users', [], until) : await createDatabase('users');
  await db.query('update public.access_settings set open_to_domain = true');
  for (const who of [ANA, BETO]) {
    await db.query('insert into auth.users (id, email) values ($1, $2)', [who.sub, who.email]);
  }
}

const info = (id: string, questionCount: number) => ({
  id,
  origin: 'cover',
  questionCount,
  shuffled: false,
  shuffleOptions: false,
  startedAt: '2026-12-12T12:00:00.000Z',
  finished: false,
});

const call = (step: Record<string, unknown>, who = ANA) =>
  asUser(db, who, (tx) =>
    tx.query('select public.save_quiz_progress($1)', [{ ...WHERE, ...step }]),
  );

/** The old round, [a, b, c, d], with a, b (wrong) and c answered. */
async function oldRound(who = ANA) {
  const queue = ['a', 'b', 'c', 'd'];
  for (const [position, correct] of [true, false, true].entries()) {
    await call(
      {
        round: { version: 1, id: OLD, queue },
        roundInfo: info(OLD, 4),
        answer: {
          roundId: OLD,
          questionId: queue[position],
          position,
          chosen: 0,
          correct,
          answeredAt: `2026-12-12T12:0${position}:00Z`,
          questionVersion: 2,
        },
      },
      who,
    );
  }
}

/** The round restored without b: a, c and d, with the answers to a and c moved from places 0 and 2 to 0 and 1. */
const restored = (positions: number[][], extra: Record<string, unknown> = {}, who = ANA) =>
  call(
    {
      round: { version: 1, id: NEW, queue: ['a', 'c', 'd'] },
      roundInfo: info(NEW, 3),
      moved: { fromRound: OLD, positions },
      ...extra,
    },
    who,
  );

const rows = async (who = ANA) =>
  (
    await asUser(db, who, (tx) =>
      tx.query<{ round_id: string; position: number; question_id: string; correct: boolean }>(
        `select round_id, position, question_id, correct, question_version, answered_at
           from public.quiz_answers order by round_id, position`,
      ),
    )
  ).rows;
const rounds = async (who = ANA) =>
  (
    await asUser(db, who, (tx) =>
      tx.query('select id, answered, correct, status from public.quiz_rounds order by id'),
    )
  ).rows;

describe('a round restored with a new id', () => {
  beforeEach(() => databaseWith());

  it('takes the answers kept, to their new places, and both rounds count again', async () => {
    await oldRound();
    const before = await rows();
    await restored([
      [0, 0],
      [2, 1],
    ]);
    expect(await rows()).toEqual([
      { ...before[1] },
      { ...before[0], round_id: NEW, position: 0 },
      { ...before[2], round_id: NEW, position: 1 },
    ]);
    expect(await rounds()).toEqual([
      { id: OLD, answered: 1, correct: 0, status: 'abandoned' },
      { id: NEW, answered: 2, correct: 2, status: 'active' },
    ]);
  });

  it('moves an answer only to a place of the same question, never over one already there', async () => {
    await oldRound();
    await restored([
      [0, 1],
      [2, 2],
    ]);
    expect((await rows()).filter((r) => r.round_id === NEW)).toEqual([]);
    await call({
      round: { version: 1, id: NEW, queue: ['a', 'c', 'd'] },
      roundInfo: info(NEW, 3),
      answer: {
        roundId: NEW,
        questionId: 'c',
        position: 1,
        chosen: 1,
        correct: false,
        answeredAt: '2026-12-12T13:00:00Z',
      },
    });
    await restored([[2, 1]]);
    expect((await rows()).map((r) => [r.round_id, r.position, r.correct])).toEqual([
      [OLD, 0, true],
      [OLD, 1, false],
      [OLD, 2, true],
      [NEW, 1, false],
    ]);
  });

  it('sent again, finds nothing left to move; an answer in the same step goes after the move', async () => {
    await oldRound();
    const answer = {
      roundId: NEW,
      questionId: 'd',
      position: 2,
      chosen: 0,
      correct: true,
      answeredAt: '2026-12-12T13:00:00Z',
    };
    await restored([[0, 0]], { answer });
    await restored([[0, 0]], { answer });
    expect(await rounds()).toEqual([
      { id: OLD, answered: 2, correct: 1, status: 'abandoned' },
      { id: NEW, answered: 2, correct: 2, status: 'active' },
    ]);
  });

  it('only with its own round: another id, the same id or another student’s rounds move nothing', async () => {
    await oldRound(BETO);
    await oldRound();
    await call({
      round: { version: 1, id: OLD, queue: ['a', 'c', 'd'] },
      roundInfo: info(OLD, 4),
      moved: { fromRound: OLD, positions: [[2, 1]] },
    });
    await call({
      round: { version: 1, id: '33333333-3333-4333-8333-333333333334', queue: ['a'] },
      roundInfo: info(NEW, 3),
      moved: { fromRound: OLD, positions: [[0, 0]] },
    });
    await call({
      round: { version: 1, id: NEW, queue: ['a'] },
      roundInfo: info(NEW, 3),
      moved: { fromRound: OLD, positions: 'no' },
    });
    expect((await rows()).every((r) => r.round_id === OLD)).toBe(true);
    await restored([[0, 0]]);
    expect((await rows(BETO)).every((r) => r.round_id === OLD)).toBe(true);
  });

  it('only from a round of the same test and section, and never from one finished', async () => {
    await oldRound();
    for (const where of [
      { quizId: 'otro-test', sectionId: 'pautas' },
      { quizId: 'practica-biocel', sectionId: 'nuevas' },
    ]) {
      await restored([[0, 0]], where);
    }
    expect((await rows()).every((r) => r.round_id === OLD)).toBe(true);
    // Finished meanwhile on another device: it keeps what it counted.
    await call({
      round: { version: 1, id: OLD, queue: ['a'] },
      roundInfo: { ...info(OLD, 4), finished: true },
    });
    await restored([
      [0, 0],
      [2, 1],
    ]);
    expect((await rows()).every((r) => r.round_id === OLD)).toBe(true);
    expect(await rounds()).toEqual([
      { id: OLD, answered: 3, correct: 2, status: 'finished' },
      { id: NEW, answered: 0, correct: 0, status: 'active' },
    ]);
  });
});

describe('before the migration', () => {
  beforeEach(() => databaseWith(MIGRATION));

  it('`moved` is ignored without an error: the answers stay in the old round', async () => {
    await oldRound();
    await restored([[0, 0]]);
    expect((await rows()).every((r) => r.round_id === OLD)).toBe(true);
    expect(await rounds()).toEqual([
      { id: OLD, answered: 3, correct: 2, status: 'abandoned' },
      { id: NEW, answered: 0, correct: 0, status: 'active' },
    ]);
  });
});
