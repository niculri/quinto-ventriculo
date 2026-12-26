// A verdict of the gymkana's writing mode turned around by the student: its answer and its round's figures change, a
// practice test's answers never do, and before the migration the second send is ignored without an error.
import type { PGlite } from '@electric-sql/pglite';
import { beforeEach, describe, expect, it } from 'vitest';
import { applyMigration, asUser, closeAfterEachTest, createDatabase } from '../pglite';

const MIGRATION = '20261211000000_gymkana_turned_verdicts.sql';
const ANA = { sub: '00000000-0000-4000-8000-0000000000a3', email: 'ana@ug.uchile.cl' };
const BETO = { sub: '00000000-0000-4000-8000-0000000000b3', email: 'beto@ug.uchile.cl' };
const R1 = '11111111-1111-4111-8111-111111111113';
const GYMKANA = { quizId: 'gymkana-32', sectionId: 'write' };
const PRACTICE = { quizId: 'practica-biocel', sectionId: 'pautas' };

closeAfterEachTest();

let db: PGlite;

async function databaseWith(until?: string) {
  db = until ? await createDatabase('users', [], until) : await createDatabase('users');
  await db.query('update public.access_settings set open_to_domain = true');
  for (const who of [ANA, BETO]) {
    await db.query('insert into auth.users (id, email) values ($1, $2)', [who.sub, who.email]);
  }
}

const info = {
  id: R1,
  origin: 'cover',
  questionCount: 2,
  shuffled: true,
  shuffleOptions: false,
  startedAt: '2026-12-11T12:00:00.000Z',
  finished: false,
};

const save = (
  where: typeof GYMKANA,
  position: number,
  questionId: string,
  correct: boolean,
  { who = ANA, finished = false } = {},
) =>
  asUser(db, who, (tx) =>
    tx.query('select public.save_quiz_progress($1)', [
      {
        ...where,
        round: { version: 1, id: R1 },
        roundInfo: { ...info, finished },
        answer: {
          roundId: R1,
          questionId,
          position,
          chosen: null,
          correct,
          answeredAt: `2026-12-11T12:0${position}:00Z`,
        },
      },
    ]),
  );

const answers = async () =>
  (
    await asUser(db, ANA, (tx) =>
      tx.query<{ question_id: string; correct: boolean; answered_at: string }>(
        'select question_id, correct, answered_at from public.quiz_answers order by position',
      ),
    )
  ).rows;
const roundFigures = async () =>
  (
    await asUser(db, ANA, (tx) =>
      tx.query('select answered, correct from public.quiz_rounds where id = $1', [R1]),
    )
  ).rows;

describe('a gymkana verdict turned around', () => {
  beforeEach(() => databaseWith());

  it('changes the answer saved and the round’s figures, and only its verdict', async () => {
    await save(GYMKANA, 0, 'T-PR-G2-1', false);
    await save(GYMKANA, 1, 'T-PR-G2-2', false);
    const before = await answers();
    await save(GYMKANA, 0, 'T-PR-G2-1', true);
    expect(await answers()).toEqual([{ ...before[0], correct: true }, before[1]]);
    expect(await roundFigures()).toEqual([{ answered: 2, correct: 1 }]);
    await save(GYMKANA, 0, 'T-PR-G2-1', false);
    expect(await roundFigures()).toEqual([{ answered: 2, correct: 0 }]);
  });

  it('never changes the answer of another station at that place', async () => {
    await save(GYMKANA, 0, 'T-PR-G2-1', false);
    await save(GYMKANA, 0, 'T-PR-G2-3', true);
    expect((await answers()).map((a) => [a.question_id, a.correct])).toEqual([
      ['T-PR-G2-1', false],
    ]);
  });

  it('never changes a practice test’s answer, not even sent again as a gymkana’s', async () => {
    await save(PRACTICE, 0, 'D-p01-03', false);
    await save(PRACTICE, 0, 'D-p01-03', true);
    await save(GYMKANA, 0, 'D-p01-03', true);
    expect((await answers()).map((a) => a.correct)).toEqual([false]);
    expect(await roundFigures()).toEqual([{ answered: 1, correct: 0 }]);
  });

  it('never changes it sent again under another gymkana or another section', async () => {
    await save(GYMKANA, 0, 'T-PR-G2-1', false);
    await save({ quizId: 'gymkana-33', sectionId: 'write' }, 0, 'T-PR-G2-1', true);
    await save({ quizId: 'gymkana-32', sectionId: 'cover' }, 0, 'T-PR-G2-1', true);
    expect((await answers()).map((a) => a.correct)).toEqual([false]);
  });

  it('never changes another student’s answer, even with the same round id', async () => {
    await save(GYMKANA, 0, 'T-PR-G2-1', false);
    await save(GYMKANA, 0, 'T-PR-G2-1', true, { who: BETO });
    expect((await answers()).map((a) => a.correct)).toEqual([false]);
  });

  it('turns a verdict of a finished round, as the correction at the end does', async () => {
    await save(GYMKANA, 0, 'T-PR-G2-1', false, { finished: true });
    await save(GYMKANA, 0, 'T-PR-G2-1', true, { finished: true });
    expect((await answers()).map((a) => a.correct)).toEqual([true]);
    expect(await roundFigures()).toEqual([{ answered: 1, correct: 1 }]);
  });
});

describe('before the migration', () => {
  beforeEach(() => databaseWith(MIGRATION));

  it('the second send is ignored without an error, and after it the turn is kept', async () => {
    await save(GYMKANA, 0, 'T-PR-G2-1', false);
    await save(GYMKANA, 0, 'T-PR-G2-1', true);
    expect((await answers()).map((a) => a.correct)).toEqual([false]);
    await applyMigration(db, 'users', MIGRATION);
    await save(GYMKANA, 0, 'T-PR-G2-1', true);
    expect((await answers()).map((a) => a.correct)).toEqual([true]);
    expect(await roundFigures()).toEqual([{ answered: 1, correct: 1 }]);
  });
});
