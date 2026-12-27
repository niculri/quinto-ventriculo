// The heatmap's answers of the tests come from an index alone, without one more for each answer to write in.
import { expect, it } from 'vitest';
import { closeAfterEachTest, createDatabase } from '../../tests/pglite';
import { applyAws } from '../testing';

closeAfterEachTest();

it('reads the days of the answers without visiting the table, with the same number of indexes', async () => {
  const db = await createDatabase('users');
  const indexes = async () => {
    const { rows } = await db.query<{ name: string }>(
      `select indexname as name from pg_indexes where tablename = 'quiz_answers' order by 1`,
    );
    return rows.map((r) => r.name);
  };
  const before = await indexes();
  await applyAws(db, 'users');
  expect(await indexes()).toEqual(before);

  await db.exec('set enable_seqscan = off; set enable_bitmapscan = off');
  const { rows } = await db.query<Record<string, string>>(
    `explain select (least(a.answered_at, now()) at time zone 'America/Santiago')::date as day, a.quiz_id, count(*)
       from public.quiz_answers a where a.user_id = $1 group by 1, 2`,
    ['00000000-0000-4000-8000-000000000001'],
  );
  const plan = rows.map((r) => r['QUERY PLAN']).join('\n');
  expect(plan).toContain('Index Only Scan using quiz_answers_question');
});
