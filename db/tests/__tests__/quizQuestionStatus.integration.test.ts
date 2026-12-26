// What a student did with each question of a test (quiz_question_status) and the version each answer was given to:
// grouped by version, only the caller's rows, and nothing for an account that is not allowed in.
import type { PGlite } from '@electric-sql/pglite';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { asUser, createDatabase } from '../pglite';

type Who = { sub: string; email: string };
const ANA: Who = { sub: '00000000-0000-4000-8000-0000000000a1', email: 'ana@ug.uchile.cl' };
const BETO: Who = { sub: '00000000-0000-4000-8000-0000000000b1', email: 'beto@ug.uchile.cl' };
const FUERA: Who = { sub: '00000000-0000-4000-8000-0000000000c1', email: 'fuera@ug.uchile.cl' };
const QUIZ = 'anatomia-2-practica';
const round = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

let db: PGlite;

beforeAll(async () => {
  db = await createDatabase('users');
});

// Deleting the accounts takes their rounds and answers with them; one test takes BETO off the list.
beforeEach(async () => {
  await db.query('delete from auth.users');
  for (const u of [ANA, BETO, FUERA]) {
    await db.query('insert into auth.users (id, email) values ($1, $2)', [u.sub, u.email]);
  }
  for (const u of [ANA, BETO]) {
    await db.query(
      `insert into public.invited_emails (email, list) values ($1, 'Curso') on conflict do nothing`,
      [u.email],
    );
  }
});

/** One answer in a round of its own, at minute `at` of a fixed day. */
async function answer(
  who: Who,
  n: number,
  questionId: string,
  correct: boolean,
  at: number,
  questionVersion?: number,
) {
  const id = round(n);
  await asUser(db, who, (tx) =>
    tx.query('select public.save_quiz_progress($1)', [
      {
        quizId: QUIZ,
        sectionId: 'pautas',
        round: { id },
        roundInfo: {
          id,
          origin: 'cover',
          questionCount: 1,
          shuffled: false,
          shuffleOptions: false,
          startedAt: '2026-11-20T10:00:00.000Z',
          finished: false,
        },
        answer: {
          roundId: id,
          questionId,
          position: 0,
          chosen: correct ? 0 : 1,
          correct,
          answeredAt: `2026-11-20T10:${String(at).padStart(2, '0')}:00.000Z`,
          ...(questionVersion ? { questionVersion } : {}),
        },
      },
    ]),
  );
}

/** Three answers to c3-1 (two to its version 2, one to 3) and one to c3-2 without a version. */
async function anaAnswers() {
  await answer(ANA, 1, 'c3-1', false, 1, 2);
  await answer(ANA, 2, 'c3-1', true, 2, 2);
  await answer(ANA, 3, 'c3-1', true, 3, 3);
  await answer(ANA, 4, 'c3-2', true, 4);
}

const status = (who: Who | null, quiz = QUIZ) =>
  asUser(db, who, async (tx) => {
    const r = await tx.query<{ r: unknown }>('select public.quiz_question_status($1) as r', [quiz]);
    return r.rows[0]!.r;
  });

describe('the state of a test’s questions', () => {
  it('saves the version of the question with each answer, and none when the answer brings none', async () => {
    await anaAnswers();
    const rows = await asUser(
      db,
      ANA,
      async (tx) =>
        (
          await tx.query(
            'select question_id, question_version from public.quiz_answers order by answered_at',
          )
        ).rows,
    );
    expect(rows).toEqual([
      { question_id: 'c3-1', question_version: 2 },
      { question_id: 'c3-1', question_version: 2 },
      { question_id: 'c3-1', question_version: 3 },
      { question_id: 'c3-2', question_version: null },
    ]);
  });

  it('one row per question and version: attempts, first and last right (by the moment), ever wrong', async () => {
    await anaAnswers();
    await answer(ANA, 5, 'c3-2', false, 0);
    expect(await status(ANA)).toEqual([
      ['c3-1', 2, 2, false, true, true],
      ['c3-1', 3, 1, true, true, false],
      ['c3-2', null, 2, false, true, true],
    ]);
  });

  it('only the caller’s rows, and only of that test', async () => {
    await anaAnswers();
    await answer(BETO, 6, 'c3-1', true, 5, 3);
    expect(await status(BETO)).toEqual([['c3-1', 3, 1, true, true, false]]);
    expect(await status(BETO, 'otro-test')).toEqual([]);
  });

  it('nothing for an account that is not allowed in, nor once it is taken off the list', async () => {
    await answer(BETO, 6, 'c3-1', true, 5, 3);
    // (written straight into the tables: save_quiz_progress() takes no answer from an account off the list)
    await db.query(
      `insert into public.quiz_rounds (id, user_id, quiz_id, section_id, origin, question_count, shuffled,
                                       shuffle_options, started_at)
       values ($1, $2, $3, 'pautas', 'cover', 1, false, false, now())`,
      [round(7), FUERA.sub, QUIZ],
    );
    await db.query(
      `insert into public.quiz_answers (user_id, round_id, quiz_id, section_id, question_id, position, chosen,
                                        correct, question_version)
       values ($1, $2, $3, 'pautas', 'c3-1', 0, 0, true, 3)`,
      [FUERA.sub, round(7), QUIZ],
    );
    expect(await status(FUERA)).toEqual([]);
    await db.query('delete from public.invited_emails where email = $1', [BETO.email]);
    expect(await status(BETO)).toEqual([]);
  });

  it('without a session it cannot be called', async () => {
    await expect(status(null)).rejects.toThrow(/permission denied/);
  });
});
