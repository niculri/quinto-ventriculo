// The migration that gives each question its answer version, on a content database as production has it: what is
// published keeps its versions and takes an answer version, and a draft with changes not published stops it whole.
import type { PGlite } from '@electric-sql/pglite';
import { beforeEach, describe, expect, it } from 'vitest';
import { CloudTarget } from '@qv/importer';
import type { MediaStore } from '@qv/importer';
import { BC, everything, quiz, serviceRpc } from '../helpers/importFixtures';
import { saveParts } from '../helpers/content';
import { queriesOn } from '../helpers/queries';
import { applyMigration, closeAfterEachTest, createDatabase } from '../pglite';

const MIGRATION = '20261204000000_quiz_answer_version.sql';

closeAfterEachTest();

let db: PGlite;
const store: MediaStore = { has: async () => true, put: async () => {} };
const published = new CloudTarget({ db: serviceRpc(() => db, []), store });
const draft = new CloudTarget({ db: serviceRpc(() => db, [], 'draft'), store });

/** As the database owner in the SQL editor (draft_drift() and draft_pending_changes() are not for the API). */
const q = async (sql: string) => (await db.query(sql)).rows;
const { service } = queriesOn(() => db);

const versions = (schema: 'public' | 'draft') =>
  q(
    `select quiz_id, id, version, answer_version from ${schema}.quiz_questions order by quiz_id, id`,
  );
const answerVersionColumns = () =>
  q(`select table_schema from information_schema.columns
      where table_name = 'quiz_questions' and column_name = 'answer_version' order by 1`);

beforeEach(async () => {
  db = await createDatabase('content', [], MIGRATION);
  await saveParts(published, everything());
  // A question that changed in two publications, as a published one can be.
  await q(`update public.quiz_questions set version = 3 where id = 'practica-bc-q2'`);
  await service('select public.reset_draft()');
});

describe('the answer version migration on a database like production', () => {
  it('with changes not published in the draft it stops, leaves nothing of it and the draft as it was', async () => {
    const p = everything();
    p.quizzes[0] = quiz('practica-bc', BC, ['¿Uno?', '¿Dos, corregida?']);
    await saveParts(draft, p);
    const pending = await q('select * from public.draft_pending_changes()');
    expect(pending).not.toEqual([]);
    await expect(applyMigration(db, 'content', MIGRATION)).rejects.toThrow(
      /the draft has changes that are not published/,
    );
    expect(await answerVersionColumns()).toEqual([]);
    expect(await q('select * from public.draft_pending_changes()')).toEqual(pending);
  });

  it('on a clean draft, every question keeps its version and one above 1 takes it as its answer version', async () => {
    await applyMigration(db, 'content', MIGRATION);
    expect(await answerVersionColumns()).toEqual([
      { table_schema: 'draft' },
      { table_schema: 'public' },
    ]);
    const expected = [
      { quiz_id: 'practica-an', id: 'practica-an-q1', version: 1, answer_version: 1 },
      { quiz_id: 'practica-bc', id: 'practica-bc-q1', version: 1, answer_version: 1 },
      { quiz_id: 'practica-bc', id: 'practica-bc-q2', version: 3, answer_version: 3 },
    ];
    expect(await versions('public')).toEqual(expected);
    expect(await versions('draft')).toEqual(expected);
    expect(await q('select * from public.draft_drift()')).toEqual([]);
    expect(await q('select * from public.draft_pending_changes()')).toEqual([]);
    const section = (
      await service<{ r: { groups: { questions: Record<string, unknown>[] }[] } }>(
        `select public.quiz_section('practica-bc', 'all') as r`,
      )
    )[0]!.r;
    expect(section.groups[0]!.questions.map((x) => [x.id, x.version, x.answerVersion])).toEqual([
      ['practica-bc-q1', 1, 1],
      ['practica-bc-q2', 3, 3],
    ]);
  });
});
