// The publishing functions keep their own time limit of 55 s.
import { describe, expect, it } from 'vitest';
import { createDatabase } from '../pglite';

/**
 * The rest of the API keeps PostgREST's 8 s. The setting lives in each function: a later `create or replace` without
 * it would take it away without a word.
 */
describe('the time limit of the publishing functions', () => {
  it('publishing and undoing (and their batches), release_summary, release_plate_changes, reset_draft and set_release_mark have statement_timeout = 55s', async () => {
    const db = await createDatabase('content');
    const { rows } = await db.query<{ fn: string; config: string[] | null }>(
      `select p.oid::regprocedure::text as fn, p.proconfig as config
         from pg_proc p
        where p.pronamespace = 'public'::regnamespace
          and p.proname in ('publish_release', 'publish_release_step', 'publish_release_finish',
                            'publish_release_discard', 'revert_release', 'revert_release_step',
                            'revert_release_finish', 'revert_release_discard', 'release_summary',
                            'release_plate_changes', 'release_reading', 'reset_draft', 'set_release_mark')
        order by 1`,
    );
    expect(rows.map((r) => r.fn)).toEqual([
      'publish_release(jsonb)',
      'publish_release_discard(jsonb)',
      'publish_release_finish(jsonb)',
      'publish_release_step(jsonb)',
      'release_plate_changes()',
      'release_reading(text)',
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

/** The statement_timeout a request through the API runs with, after api_time_limit(), for the path it asks. */
async function limitFor(path: string | null, role = 'service_role'): Promise<string> {
  const db = await createDatabase('content');
  await db.exec(`begin; set local role ${role}; set local statement_timeout = '8s';`);
  if (path !== null) await db.query(`select set_config('request.path', $1, true)`, [path]);
  await db.query('select public.api_time_limit()');
  const { rows } = await db.query<{ limit: string }>(
    `select current_setting('statement_timeout') as limit`,
  );
  await db.exec('rollback');
  return rows[0]!.limit;
}

describe('api_time_limit(), PostgREST’s pre-request', () => {
  it('a call to a function with its own statement_timeout runs with it', async () => {
    expect(await limitFor('/rpc/release_summary')).toBe('55s');
    expect(await limitFor('/rpc/release_plate_changes')).toBe('55s');
  });

  it('any other request keeps the role’s limit', async () => {
    expect(await limitFor('/rpc/release_task')).toBe('8s');
    expect(await limitFor('/rpc/no_such_function')).toBe('8s');
    expect(await limitFor('/anki_cards')).toBe('8s');
    expect(await limitFor(null)).toBe('8s');
  });

  it('anon and authenticated can run it, so their requests are not refused', async () => {
    expect(await limitFor('/rpc/release_task', 'anon')).toBe('8s');
    expect(await limitFor('/rpc/release_summary', 'authenticated')).toBe('55s');
  });
});
