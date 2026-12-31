// «Uso» computed ahead: admin_refresh_usage() keeps the catalog's groups and the figures, refresh_usage_snapshot() (the
// job) recomputes them, and admin_usage_snapshot() reads them back, only for an administrator.
import { describe, expect, it } from 'vitest';
import type { PGlite } from '../pglite';
import { OWNER_EMAIL, closeAfterEachTest } from '../pglite';
import { callAs, signIn, usersDatabaseWith } from '../helpers/users';
import type { SignedIn } from '../helpers/users';

closeAfterEachTest();

const ANA = { sub: '11111111-1111-4111-8111-1111111111a1', email: 'ana@ug.uchile.cl' };
const OWNER = { sub: '11111111-1111-4111-8111-1111111111c3', email: OWNER_EMAIL };
const GROUPS = { decks: { '1001': ['u1', 'a1', 'c1'] }, quizzes: {} };

let db: PGlite;

interface Snapshot {
  computed_at: string;
  groups_hash: string;
  usage: { generated_at: string; decks: { deck_id: string; answers: number }[] };
  atlas: { last_7: unknown };
  activity: { days: unknown[] };
}

const snapshot = (who: SignedIn | null) =>
  callAs<Snapshot | null>(db, who, 'select public.admin_usage_snapshot() as r');
const refresh = (who: SignedIn | null, groups: object = GROUPS, hash = 'h1') =>
  callAs<Snapshot>(db, who, 'select public.admin_refresh_usage($1::jsonb, $2) as r', [
    JSON.stringify(groups),
    hash,
  ]);
const answers = (count: number) =>
  db.query(
    `insert into public.study_days (user_id, day, deck_id, answers)
     values ($1, public.site_day(now()), '1001', $2)
     on conflict (user_id, day, deck_id) do update set answers = excluded.answers`,
    [ANA.sub, count],
  );

describe('usage snapshot', () => {
  it('is empty until the groups arrive, and the job then does nothing', async () => {
    db = await usersDatabaseWith([OWNER]);
    const owner = await signIn(db, OWNER);
    expect(await snapshot(owner)).toBeNull();
    const { rows } = await db.query<{ r: unknown }>('select public.refresh_usage_snapshot() as r');
    expect(rows[0]!.r).toBeNull();
  });

  it('computes the same figures as the live functions, with the groups and their hash', async () => {
    db = await usersDatabaseWith([ANA, OWNER]);
    const owner = await signIn(db, OWNER);
    await answers(12);
    const s = await refresh(owner);
    expect(s.groups_hash).toBe('h1');
    expect(s.usage.decks).toEqual([expect.objectContaining({ deck_id: 'u1', answers: 12 })]);
    expect(s.activity.days).toHaveLength(365);
    expect(s.atlas.last_7).toBeDefined();
    const live = await callAs<Snapshot['usage']>(
      db,
      owner,
      'select public.admin_usage($1::jsonb) as r',
      [JSON.stringify({ ...GROUPS, exact: true })],
    );
    expect({ ...s.usage, generated_at: null }).toEqual({ ...live, generated_at: null });
    expect(await snapshot(owner)).toEqual(s);
  });

  it('the job recomputes with the groups it kept', async () => {
    db = await usersDatabaseWith([ANA, OWNER]);
    const owner = await signIn(db, OWNER);
    await answers(3);
    await refresh(owner);
    await answers(8);
    expect((await snapshot(owner))!.usage.decks[0]!.answers).toBe(3);
    await db.query('select public.refresh_usage_snapshot()');
    expect((await snapshot(owner))!.usage.decks[0]!.answers).toBe(8);
  });

  it('refuses groups or a hash that do not fit', async () => {
    db = await usersDatabaseWith([OWNER]);
    const owner = await signIn(db, OWNER);
    await expect(refresh(owner, GROUPS, '')).rejects.toThrow(/hash/);
    await expect(
      callAs(db, owner, `select public.admin_refresh_usage('[]'::jsonb, 'h') as r`),
    ).rejects.toThrow(/object/);
    expect(await snapshot(owner)).toBeNull();
  });

  it('is only for an administrator; the figures and the job are for nobody', async () => {
    db = await usersDatabaseWith([ANA, OWNER]);
    const ana = await signIn(db, ANA);
    const owner = await signIn(db, OWNER);
    await refresh(owner);
    await expect(snapshot(null)).rejects.toThrow(/permission denied/);
    await expect(snapshot(ana)).rejects.toThrow(/admin_only/);
    await expect(refresh(ana)).rejects.toThrow(/admin_only/);
    for (const fn of [
      'refresh_usage_snapshot()',
      `usage_figures('{}'::jsonb)`,
      'usage_atlas_figures()',
      'usage_activity_figures()',
    ]) {
      await expect(callAs(db, owner, `select public.${fn} as r`)).rejects.toThrow(
        /permission denied/,
      );
    }
    await expect(
      callAs(db, owner, 'select count(*) as r from public.usage_snapshot'),
    ).rejects.toThrow(/permission denied/);
  });
});
