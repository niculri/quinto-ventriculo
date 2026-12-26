// A card published with another guid: reconcile_cards() gives the student's progress to the one that takes its place.
import type { PGlite } from '@electric-sql/pglite';
import { beforeEach, expect, it } from 'vitest';
import { asUser, closeAfterEachTest, createDatabase } from '../../tests/pglite';
import { applyAws } from '../testing';

closeAfterEachTest();
let db: PGlite;

const ANA = { sub: '00000000-0000-4000-8000-00000000000a', email: 'ana@ug.uchile.cl' };
const DECK = '2059400110';

beforeEach(async () => {
  db = await createDatabase('users');
  await applyAws(db, 'users');
  await db.query('update public.access_settings set open_to_domain = true');
  await db.query('insert into auth.users (id, email) values ($1, $2)', [ANA.sub, ANA.email]);
});

const studied = (guid: string, day: number) =>
  db.query(
    `insert into public.card_states (user_id, note_guid, ord, deck_id, phase, interday, due, last_review, reps)
     values ($1, $2, 0, $3, 'review', true, now(), $4, $5)`,
    [ANA.sub, guid, DECK, `2026-12-0${String(day)}T12:00:00Z`, day],
  );
const passes = (from: string, to: string, deckId: string | null = DECK) => ({
  noteGuid: from,
  ord: 0,
  deckId: null,
  to: { noteGuid: to, ord: 0, deckId },
});
const reconcile = (since: number, upTo: number, ...changes: object[]) =>
  asUser(db, ANA, async (tx) => {
    const { rows } = await tx.query<{ r: { changed: number } }>(
      'select public.reconcile_cards($1) as r',
      [{ since, upTo, changes }],
    );
    return rows[0]!.r;
  });
const states = async () => {
  const { rows } = await db.query<{ note_guid: string; reps: number; retired: boolean }>(
    'select note_guid, reps, retired_at is not null as retired from public.card_states order by 1',
  );
  return rows.map((r) => [r.note_guid, r.reps, r.retired]);
};

it('passes the progress, also through a card that is gone too', async () => {
  await studied('a', 3);
  await reconcile(0, 5, passes('a', 'b', null), passes('b', 'c'));
  expect(await states()).toEqual([['c', 3, false]]);
});

it('leaves it retired when the one that took it is not on the site', async () => {
  await studied('a', 3);
  await reconcile(0, 5, passes('a', 'b', null));
  expect(await states()).toEqual([['b', 3, true]]);
});

it('keeps the one studied last when there is progress in both', async () => {
  await studied('a', 3);
  await studied('b', 2);
  await studied('x', 1);
  await studied('y', 4);
  await reconcile(0, 5, passes('a', 'b'), passes('x', 'y'));
  expect(await states()).toEqual([
    ['b', 3, false],
    ['y', 4, false],
  ]);
});

it('does nothing to who never studied it', async () => {
  await studied('z', 1);
  expect(await reconcile(0, 5, passes('a', 'b'))).toMatchObject({ changed: 0 });
  expect(await states()).toEqual([['z', 1, false]]);
});
