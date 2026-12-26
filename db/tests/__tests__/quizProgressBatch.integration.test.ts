// A practice test's steps saved in one call: save_quiz_progress() takes a list of answers besides one answer, checks
// each, inserts them together with the same rule on conflict and counts each round touched once.
import type { PGlite } from '@electric-sql/pglite';
import { beforeEach, describe, expect, it } from 'vitest';
import { applyMigration, asUser, closeAfterEachTest, createDatabase } from '../pglite';

const MIGRATION = '20261218000000_quiz_progress_batch.sql';
const ANA = { sub: '00000000-0000-4000-8000-0000000000a5', email: 'ana@ug.uchile.cl' };
const R1 = '11111111-1111-4111-8111-111111111115';
const R2 = '22222222-2222-4222-8222-222222222225';
const PRACTICE = { quizId: 'practica-demo', sectionId: 'pautas' };
const GYMKANA = { quizId: 'gymkana-40', sectionId: 'write' };

closeAfterEachTest();

let db: PGlite;

async function databaseWith(until?: string) {
  db = until ? await createDatabase('users', [], until) : await createDatabase('users');
  await db.query('update public.access_settings set open_to_domain = true');
  await db.query('insert into auth.users (id, email) values ($1, $2)', [ANA.sub, ANA.email]);
}

const info = (id: string, finished = false) => ({
  id,
  origin: 'cover',
  questionCount: 6,
  shuffled: false,
  shuffleOptions: false,
  startedAt: '2026-12-18T12:00:00.000Z',
  finished,
});

const answer = (roundId: string, position: number, correct: boolean, over = {}) => ({
  roundId,
  questionId: `q${position}`,
  position,
  chosen: correct ? 1 : 0,
  correct,
  answeredAt: `2026-12-18T12:0${position}:00Z`,
  ...over,
});

const save = (step: Record<string, unknown>, where = PRACTICE) =>
  asUser(db, ANA, (tx) =>
    tx.query('select public.save_quiz_progress($1)', [
      { ...where, round: { version: 1, id: R1 }, roundInfo: info(R1), ...step },
    ]),
  );

const answers = async () =>
  (
    await asUser(db, ANA, (tx) =>
      tx.query<{ round_id: string; position: number; question_id: string; correct: boolean }>(
        'select round_id, position, question_id, correct from public.quiz_answers order by round_id, position',
      ),
    )
  ).rows.map((a) => [a.round_id === R1 ? 'r1' : 'r2', a.position, a.question_id, a.correct]);

const figures = async () =>
  (
    await asUser(db, ANA, (tx) =>
      tx.query<{ id: string; answered: number; correct: number; status: string }>(
        'select id, answered, correct, status from public.quiz_rounds order by id',
      ),
    )
  ).rows.map((r) => [r.id === R1 ? 'r1' : 'r2', r.answered, r.correct, r.status]);

describe('a list of answers', () => {
  beforeEach(() => databaseWith());

  it('saves them all in one call and counts the round once', async () => {
    await save({
      answers: [answer(R1, 0, true), answer(R1, 1, false), answer(R1, 2, true)],
    });
    expect(await answers()).toEqual([
      ['r1', 0, 'q0', true],
      ['r1', 1, 'q1', false],
      ['r1', 2, 'q2', true],
    ]);
    expect(await figures()).toEqual([['r1', 3, 2, 'active']]);
  });

  it('one answer alone, as a web still cached sends it, is saved as before', async () => {
    await save({ answer: answer(R1, 0, true) });
    await save({ answer: answer(R1, 1, false) });
    expect(await figures()).toEqual([['r1', 2, 1, 'active']]);
  });

  it('with both, the answer and every one of the list', async () => {
    await save({ answer: answer(R1, 0, true), answers: [answer(R1, 1, true)] });
    expect((await answers()).map((a) => a[1])).toEqual([0, 1]);
    expect(await figures()).toEqual([['r1', 2, 2, 'active']]);
  });

  it('an answer saved once is kept, even sent again in a list', async () => {
    await save({ answers: [answer(R1, 0, true)] });
    await save({ answers: [answer(R1, 0, false), answer(R1, 1, false)] });
    expect(await answers()).toEqual([
      ['r1', 0, 'q0', true],
      ['r1', 1, 'q1', false],
    ]);
    expect(await figures()).toEqual([['r1', 2, 1, 'active']]);
  });

  it('two answers at the same place of a practice test: the first, as sent one after the other', async () => {
    await save({ answers: [answer(R1, 0, false), answer(R1, 0, true)] });
    expect(await answers()).toEqual([['r1', 0, 'q0', false]]);
  });

  it('counts each round touched, and the end of the round after its answers', async () => {
    await save({});
    await save({ round: { version: 1, id: R2 }, roundInfo: info(R2) });
    await save({
      round: { version: 1, id: R2 },
      roundInfo: info(R2, true),
      answers: [answer(R1, 0, true), answer(R2, 0, false), answer(R2, 1, true)],
    });
    expect(await figures()).toEqual([
      ['r1', 1, 1, 'abandoned'],
      ['r2', 2, 1, 'finished'],
    ]);
  });

  it('an essay in the list keeps its criteria and points', async () => {
    await save({
      answers: [
        answer(R1, 0, true),
        answer(R1, 1, true, { chosen: null, criteria: ['a', 'c-2'], score: 2.5 }),
      ],
    });
    const rows = await asUser(db, ANA, (tx) =>
      tx.query<{ criteria: string[] | null; score: string | null }>(
        'select criteria, score::text from public.quiz_answers order by position',
      ),
    );
    expect(rows.rows).toEqual([
      { criteria: null, score: null },
      { criteria: ['a', 'c-2'], score: '2.50' },
    ]);
  });

  it('refuses the whole step if one answer of the list has criteria that are not a list of ids', async () => {
    await expect(
      save({
        answers: [
          answer(R1, 0, true),
          answer(R1, 1, true, { chosen: null, criteria: ['a', 7], score: 1 }),
        ],
      }),
    ).rejects.toThrow(/criteria must be a list of ids/);
    await expect(
      save({ answers: [answer(R1, 1, true, { chosen: null, criteria: 'a', score: 1 })] }),
    ).rejects.toThrow(/criteria must be a list of ids/);
    expect(await answers()).toEqual([]);
    expect(await figures()).toEqual([]);
  });

  it('refuses answers that are not a list, and more than 50', async () => {
    await expect(save({ answers: answer(R1, 0, true) })).rejects.toThrow(/answers must be a list/);
    const many = Array.from({ length: 51 }, (_, i) => answer(R1, i, true));
    await expect(save({ answers: many })).rejects.toThrow(/too_many_answers/);
    await expect(save({ answer: many[0], answers: many.slice(1, 51) })).rejects.toThrow(
      /too_many_answers/,
    );
    await save({ answers: many.slice(0, 50) });
    expect(await figures()).toEqual([['r1', 50, 50, 'active']]);
  });
});

describe('a gymkana’s writing mode', () => {
  beforeEach(() => databaseWith());

  it('turns a verdict sent in a list, the last one sent for its station counting', async () => {
    await save({ answers: [answer(R1, 0, false), answer(R1, 1, false)] }, GYMKANA);
    await save(
      { answers: [answer(R1, 0, true), answer(R1, 0, false), answer(R1, 0, true)] },
      GYMKANA,
    );
    expect(await answers()).toEqual([
      ['r1', 0, 'q0', true],
      ['r1', 1, 'q1', false],
    ]);
    expect(await figures()).toEqual([['r1', 2, 1, 'active']]);
  });

  it('an answer given and turned in the same list is saved with its last verdict', async () => {
    await save({ answers: [answer(R1, 0, false), answer(R1, 0, true)] }, GYMKANA);
    expect(await answers()).toEqual([['r1', 0, 'q0', true]]);
  });

  it('never turns another station’s answer at that place', async () => {
    await save({ answers: [answer(R1, 0, false)] }, GYMKANA);
    await save({ answers: [answer(R1, 0, true, { questionId: 'otra' })] }, GYMKANA);
    expect(await answers()).toEqual([['r1', 0, 'q0', false]]);
  });
});

describe('before the migration', () => {
  beforeEach(() => databaseWith(MIGRATION));

  it('a list is ignored without an error; after it, it is saved', async () => {
    await save({ answers: [answer(R1, 0, true)] });
    expect(await answers()).toEqual([]);
    await applyMigration(db, 'users', MIGRATION);
    await save({ answers: [answer(R1, 0, true)] });
    expect(await figures()).toEqual([['r1', 1, 1, 'active']]);
  });
});
