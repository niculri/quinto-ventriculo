// The publishing functions keep their own time limit of 55 s.
import { describe, expect, it } from 'vitest';
import { createDatabase } from '../pglite';

/**
 * The rest of the API keeps PostgREST's 8 s. The setting lives in each function: a later `create or replace` without
 * it would take it away without a word.
 */
describe('the time limit of the publishing functions', () => {
  it('publishing and undoing (and their batches), release_summary, reset_draft and set_release_mark have statement_timeout = 55s', async () => {
    const db = await createDatabase('content');
    const { rows } = await db.query<{ fn: string; config: string[] | null }>(
      `select p.oid::regprocedure::text as fn, p.proconfig as config
         from pg_proc p
        where p.pronamespace = 'public'::regnamespace
          and p.proname in ('publish_release', 'publish_release_step', 'publish_release_finish',
                            'publish_release_discard', 'revert_release', 'revert_release_step',
                            'revert_release_finish', 'revert_release_discard', 'release_summary', 'reset_draft',
                            'set_release_mark')
        order by 1`,
    );
    expect(rows.map((r) => r.fn)).toEqual([
      'publish_release(jsonb)',
      'publish_release_discard(jsonb)',
      'publish_release_finish(jsonb)',
      'publish_release_step(jsonb)',
      'release_summary()',
      'reset_draft()',
      'revert_release(jsonb)',
      'revert_release_discard(jsonb)',
      'revert_release_finish(jsonb)',
      'revert_release_step(jsonb)',
      'set_release_mark(text,text,boolean,text)',
    ]);
    for (const r of rows) expect(r.config ?? []).toContain('statement_timeout=55s');
  });
});
