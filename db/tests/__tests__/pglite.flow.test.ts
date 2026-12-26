// Tests that the databases of the tests live at the same hour and draw the same randomness in every run.
import { expect, it } from 'vitest';
import { closeAfterEachTest, createFreshDatabase } from '../pglite';

closeAfterEachTest();

it('tells the time of the tests, not the computer’s', async () => {
  const db = await createFreshDatabase('users');
  const { rows } = await db.query<{ day: string }>(
    `select to_char(now() at time zone 'America/Santiago', 'YYYY-MM-DD HH24') as day`,
  );
  expect(rows).toEqual([{ day: '2026-12-28 12' }]);
});
