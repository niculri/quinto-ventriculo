// Bringing Cloudflare's opens and errors to the panel's tables: again and again, without touching what the site wrote.
import type { PGlite } from '@electric-sql/pglite';
import { beforeEach, expect, it } from 'vitest';
import { closeAfterEachTest, createDatabase } from '../../tests/pglite';
import { applyAws } from '../testing';

closeAfterEachTest();
let db: PGlite;

beforeEach(async () => {
  db = await createDatabase('users');
  await applyAws(db, 'users');
});

const open = (hour: number, path: string) => ({
  at: `2026-11-10T${String(hour)}:00:00Z`,
  kind: 'note',
  path,
  context: '',
});
const error = {
  ...{ at: '2026-11-10T14:00:00Z', page: '/x', kind: 'error', message: 'm', version: 'v' },
  ...{ os: '', browser: '', viewport: '', phone: null, stack: '', account: null },
};
async function bring(p: object, clear: boolean) {
  const { rows } = await db.query<{ now: unknown }>(
    `select panel.bring_events($1, '2026-11-10', '2026-11-11', $2) as now`,
    [JSON.stringify(p), clear],
  );
  return rows[0]?.now;
}

it('replaces what was brought of that day, never what the site wrote', async () => {
  await db.query('select panel.record_events($1)', [
    JSON.stringify({ usage: [open(12, 'own')], errors: [error] }),
  ]);
  expect(await bring({ usage: [open(13, 'a'), open(14, 'b')], errors: [error] }, true)).toEqual({
    usage: 2,
    errors: 1,
  });
  expect(await bring({ usage: [open(15, 'c')], errors: [] }, false)).toEqual({
    usage: 3,
    errors: 1,
  });
  expect(await bring({ usage: [open(13, 'a')], errors: [] }, true)).toEqual({
    usage: 1,
    errors: 0,
  });
  const { rows } = await db.query<{ path: string }>(
    'select path from panel.usage_events order by path',
  );
  expect(rows.map((r) => r.path)).toEqual(['a', 'own']);
});
