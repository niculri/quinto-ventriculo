// An essay answered in a practice test: its criteria and score are kept, checked and only the student's own; what the
// student wrote is never there; and every reader of the answers goes on as before.
import type { PGlite } from '@electric-sql/pglite';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { callAs, signIn } from '../helpers/users';
import { applyMigration, asUser, createDatabase } from '../pglite';

type Who = { sub: string; email: string };
const ANA: Who = { sub: '00000000-0000-4000-8000-0000000000a2', email: 'ana@ug.uchile.cl' };
const BETO: Who = { sub: '00000000-0000-4000-8000-0000000000b2', email: 'beto@ug.uchile.cl' };
const QUIZ = 'salud-publica-practica';
const R1 = '11111111-1111-4111-8111-111111111112';

let db: PGlite;

beforeAll(async () => {
  db = await createDatabase('users');
  await db.query('update public.access_settings set open_to_domain = true');
});

beforeEach(async () => {
  // Deleting the accounts takes everything a test saved for them.
  await db.query('delete from auth.users');
  for (const u of [ANA, BETO]) {
    await db.query('insert into auth.users (id, email) values ($1, $2)', [u.sub, u.email]);
  }
});

const ROUND = {
  version: 1,
  id: R1,
  queue: ['E-1', 'E-2', 'C-1'],
  index: 0,
  top: 0,
  answers: [],
  screen: 'question',
  finished: false,
};
const INFO = {
  id: R1,
  origin: 'cover',
  questionCount: 3,
  shuffled: false,
  shuffleOptions: false,
  startedAt: '2026-12-02T12:00:00.000Z',
  finished: false,
};

const save = (who: Who, answer: Record<string, unknown>) =>
  asUser(db, who, (tx) =>
    tx.query('select public.save_quiz_progress($1)', [
      {
        quizId: QUIZ,
        sectionId: 'desarrollo',
        round: ROUND,
        roundInfo: INFO,
        answer: {
          roundId: R1,
          questionId: 'E-1',
          position: 0,
          chosen: null,
          correct: true,
          answeredAt: '2026-12-02T12:01:00Z',
          ...answer,
        },
      },
    ]),
  );
const rows = <T>(who: Who, sql: string) =>
  asUser(db, who, async (tx) => (await tx.query<T>(sql)).rows);
const MANY_CRITERIA = Array.from({ length: 21 }, (_, i) => `c${i}`);
const answerThreeQuestions = async () => {
  await save(ANA, { criteria: ['a-tipo', 'b-2'], score: 1.105, questionVersion: 2 });
  await save(ANA, {
    position: 1,
    questionId: 'E-2',
    correct: false,
    criteria: [],
    score: 0,
    answeredAt: '2026-12-02T12:02:00Z',
  });
  await save(ANA, {
    position: 2,
    questionId: 'C-1',
    chosen: 1,
    correct: true,
    answeredAt: '2026-12-02T12:03:00Z',
  });
};
/** A fourth answer, with as many criteria and as high a score as are accepted. */
const answerAtTheLimits = () =>
  save(ANA, { position: 4, questionId: 'E-4', criteria: MANY_CRITERIA.slice(1), score: 20 });

describe('an essay answer in the users database', () => {
  it('keeps the criteria marked and the score with two decimals; the round counts it as right', async () => {
    await answerThreeQuestions();
    expect(
      await rows(
        ANA,
        'select question_id, chosen, correct, score::float8 as score, criteria from public.quiz_answers order by position',
      ),
    ).toEqual([
      { question_id: 'E-1', chosen: null, correct: true, score: 1.11, criteria: ['a-tipo', 'b-2'] },
      { question_id: 'E-2', chosen: null, correct: false, score: 0, criteria: [] },
      { question_id: 'C-1', chosen: 1, correct: true, score: null, criteria: null },
    ]);
    expect(
      await rows(ANA, 'select answered, correct from public.quiz_rounds where id = ' + `'${R1}'`),
    ).toEqual([{ answered: 3, correct: 2 }]);
  });

  it('nothing of what the student wrote: the round saved is only the round', async () => {
    await answerThreeQuestions();
    const [p] = await rows<{ keys: string[] }>(
      ANA,
      'select array(select jsonb_object_keys(round) order by 1) as keys from public.quiz_progress',
    );
    expect(p!.keys).not.toContain('drafts');
  });

  it('refuses a negative score, more than twenty criteria, an id out of the pattern, criteria that are not a list of ids, one without the other, and something chosen', async () => {
    const at = (position: number) => ({ position, questionId: `E-${position}` });
    await expect(save(ANA, { ...at(3), criteria: ['a'], score: -0.5 })).rejects.toThrow(
      /check constraint/,
    );
    await expect(save(ANA, { ...at(3), criteria: MANY_CRITERIA, score: 1 })).rejects.toThrow(
      /check constraint/,
    );
    await expect(save(ANA, { ...at(3), criteria: ['A b'], score: 1 })).rejects.toThrow(
      /check constraint/,
    );
    await expect(save(ANA, { ...at(3), criteria: ['x'.repeat(33)], score: 1 })).rejects.toThrow(
      /check constraint/,
    );
    // Joined with commas they would read as two good ids.
    await expect(save(ANA, { ...at(3), criteria: ['a,b'], score: 1 })).rejects.toThrow(
      /check constraint/,
    );
    await expect(save(ANA, { ...at(3), criteria: 'a-tipo', score: 1 })).rejects.toThrow(
      /criteria must be a list of ids/,
    );
    await expect(save(ANA, { ...at(3), criteria: ['a', 7], score: 1 })).rejects.toThrow(
      /criteria must be a list of ids/,
    );
    await expect(save(ANA, { ...at(3), criteria: ['a'] })).rejects.toThrow(/check constraint/);
    await expect(save(ANA, { ...at(3), score: 1 })).rejects.toThrow(/check constraint/);
    await expect(save(ANA, { ...at(3), chosen: 0, criteria: ['a'], score: 1 })).rejects.toThrow(
      /check constraint/,
    );
    await expect(
      db.query(
        `insert into public.quiz_answers (user_id, round_id, quiz_id, section_id, question_id, position, correct, score, criteria)
         values ($1, $2, $3, 'desarrollo', 'E-9', 9, true, 1, array['a', null])`,
        [ANA.sub, R1, QUIZ],
      ),
    ).rejects.toThrow(/check constraint/);
    await answerAtTheLimits();
  });

  it('each student reads and writes only their own scores', async () => {
    await answerThreeQuestions();
    expect(await rows(BETO, 'select * from public.quiz_answers')).toEqual([]);
    await expect(
      asUser(db, BETO, (tx) =>
        tx.query(`update public.quiz_answers set score = 0 where user_id = '${ANA.sub}'`),
      ),
    ).rejects.toThrow(/permission denied/);
    await expect(
      asUser(db, BETO, (tx) =>
        tx.query(
          `insert into public.quiz_answers (user_id, round_id, quiz_id, section_id, question_id, position, correct, score, criteria)
           values ($1, $2, $3, 'desarrollo', 'E-1', 0, true, 1, '{}')`,
          [ANA.sub, R1, QUIZ],
        ),
      ),
    ).rejects.toThrow(/permission denied/);
  });

  it('the readers of the answers go on: the state of each question and the student’s copy of their data', async () => {
    await answerThreeQuestions();
    await answerAtTheLimits();
    const [status] = await rows<{ s: unknown }>(
      ANA,
      `select public.quiz_question_status('${QUIZ}') as s`,
    );
    expect(status!.s).toEqual([
      ['C-1', null, 1, true, true, false],
      ['E-1', 2, 1, true, true, false],
      ['E-2', null, 1, false, false, true],
      ['E-4', null, 1, true, true, false],
    ]);
    const copy = await callAs<{ tables: { quiz_answers: Record<string, unknown>[] } }>(
      db,
      await signIn(db, ANA),
      'select public.export_my_data() as r',
    );
    expect(copy.tables.quiz_answers[0]).toMatchObject({
      question_id: 'E-1',
      score: 1.11,
      criteria: ['a-tipo', 'b-2'],
    });
  });
});

describe('the web with essays and a database without the migration', () => {
  it('saves an essay without its score and a question with alternatives as always, but reading the scores needs the migration, which keeps those rows', async () => {
    const old = await createDatabase('users', [], '20261205000000_quiz_essay_score.sql');
    await old.query('update public.access_settings set open_to_domain = true');
    await old.query('insert into auth.users (id, email) values ($1, $2)', [ANA.sub, ANA.email]);
    const step = (answer: Record<string, unknown>) =>
      asUser(old, ANA, (tx) =>
        tx.query('select public.save_quiz_progress($1)', [
          {
            quizId: QUIZ,
            sectionId: 'desarrollo',
            round: ROUND,
            roundInfo: INFO,
            answer: { roundId: R1, chosen: null, answeredAt: '2026-12-02T12:01:00Z', ...answer },
          },
        ]),
      );
    await step({ questionId: 'E-1', position: 0, correct: true, criteria: ['a'], score: 1 });
    await step({ questionId: 'C-1', position: 2, chosen: 1, correct: false });
    const read = (sql: string) => asUser(old, ANA, async (tx) => (await tx.query(sql)).rows);
    expect(await read('select question_id, chosen, correct from public.quiz_answers')).toEqual([
      { question_id: 'E-1', chosen: null, correct: true },
      { question_id: 'C-1', chosen: 1, correct: false },
    ]);
    await expect(read('select score from public.quiz_answers')).rejects.toThrow(/score/);
    await applyMigration(old, 'users', '20261205000000_quiz_essay_score.sql');
    expect(await read('select question_id, score, criteria from public.quiz_answers')).toEqual([
      { question_id: 'E-1', score: null, criteria: null },
      { question_id: 'C-1', score: null, criteria: null },
    ]);
  });
});
