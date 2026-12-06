// The publishing functions keep their own time limit of 55 s.
import { describe, expect, it } from 'vitest';
import { createDatabase } from '../pglite';

/**
 * The rest of the API keeps PostgREST's 8 s. The setting lives in each function: a later `create or replace` without
 * it would take it away without a word.
 */
describe('the time limit of the publishing functions', () => {
  it('publish_release, revert_release, release_summary, reset_draft and set_release_mark have statement_timeout = 55s', async () => {
    const db = await createDatabase('content');
    const { rows } = await db.query<{ fn: string; config: string[] | null }>(
      `select p.oid::regprocedure::text as fn, p.proconfig as config
         from pg_proc p
        where p.pronamespace = 'public'::regnamespace
          and p.proname in ('publish_release', 'revert_release', 'release_summary', 'reset_draft', 'set_release_mark')
        order by 1`,
    );
    expect(rows.map((r) => r.fn)).toEqual([
      'publish_release(jsonb)',
      'release_summary()',
      'reset_draft()',
      'revert_release(jsonb)',
      'set_release_mark(text,text,boolean,text)',
    ]);
    for (const r of rows) expect(r.config ?? []).toContain('statement_timeout=55s');
  });
});
