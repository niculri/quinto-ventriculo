// studied_notes() and admin_studied_notes(): which notes of a release some student has progress on, for the review.
import { beforeEach, describe, expect, it } from 'vitest';
import { OWNER_EMAIL, asUser, closeAfterEachTest } from '../pglite';
import type { PGlite } from '../pglite';
import { signIn, usersDatabaseWith } from '../helpers/users';
import type { SignedIn } from '../helpers/users';

closeAfterEachTest();

const owner = { sub: '00000000-0000-4000-8000-000000000001', email: OWNER_EMAIL };
const ana = { sub: '00000000-0000-4000-8000-000000000002', email: 'ana@ug.uchile.cl' };

let db: PGlite;
let signedOwner: SignedIn;
let signedAna: SignedIn;

beforeEach(async () => {
  db = await usersDatabaseWith([owner, ana]);
  signedOwner = await signIn(db, owner);
  signedAna = await signIn(db, ana);
  await db.query(
    `insert into public.card_states (user_id, note_guid, ord, deck_id, phase, due, last_review, interday, retired_at)
     values ($1, 'seen', 0, '10', 'review', now(), now(), true, null),
            ($1, 'only-new', 0, '10', 'new', null, null, false, null),
            ($1, 'retired', 0, '10', 'learning', now(), now(), false, now()),
            ($2, 'forgotten', 1, '10', 'new', null, null, false, null)`,
    [ana.sub, owner.sub],
  );
  await db.query(
    `insert into public.review_log (user_id, action, note_guid, ord, deck_id, phase_before, phase_after)
     values ($1, 'forget', 'forgotten', 1, '10', 'review', 'new')`,
    [owner.sub],
  );
});

const studied = async (guids: string[]) =>
  (
    await db.query<{ note_guid: string }>('select * from public.studied_notes($1)', [guids])
  ).rows.map((r) => r.note_guid);

describe('studied_notes', () => {
  it('a card state past new (a retired one too) or any row of the log, of any student; each note once, in order', async () => {
    expect(
      await studied([
        'only-new',
        'seen',
        'retired',
        'forgotten',
        'seen',
        'never',
        'with space',
        '',
      ]),
    ).toEqual(['forgotten', 'retired', 'seen']);
    expect(await studied([])).toEqual([]);
  });

  it('at most 1000 notes, never null; only the owner and the service role', async () => {
    await expect(studied(Array.from({ length: 1001 }, (_, i) => `g${i}`))).rejects.toThrow(
      /at most 1000/,
    );
    await expect(db.query('select * from public.studied_notes(null)')).rejects.toThrow(
      /at most 1000/,
    );
    for (const claims of [signedOwner, signedAna, null]) {
      await expect(
        asUser(db, claims, (tx) => tx.query(`select * from public.studied_notes(array['seen'])`)),
      ).rejects.toThrow(/permission denied/);
    }
  });
});

describe('admin_studied_notes', () => {
  it('the same for an administrator; nobody else', async () => {
    const r = await asUser(db, signedOwner, (tx) =>
      tx.query(`select * from public.admin_studied_notes(array['seen', 'only-new'])`),
    );
    expect(r.rows).toEqual([{ note_guid: 'seen' }]);
    await expect(
      asUser(db, signedAna, (tx) =>
        tx.query(`select * from public.admin_studied_notes(array['seen'])`),
      ),
    ).rejects.toThrow(/Solo para administradores/);
    await expect(
      asUser(db, null, (tx) => tx.query(`select * from public.admin_studied_notes(array['seen'])`)),
    ).rejects.toThrow(/permission denied/);
  });
});
