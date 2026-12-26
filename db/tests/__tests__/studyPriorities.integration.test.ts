// The priorities each student studies of an assessment, and the counts by priority of what was seen: the choice in
// assessment_settings, each row's priority (set_card_priorities()) and deck_progress() and home_counts() by priority.
import type { PGlite } from '@electric-sql/pglite';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { applyMigration, asUser, createDatabase } from '../pglite';

const ANA = { sub: '00000000-0000-4000-8000-00000000005a', email: 'ana@ug.uchile.cl' };
const BETO = { sub: '00000000-0000-4000-8000-00000000005b', email: 'beto@ug.uchile.cl' };
const OUTSIDER = { sub: '00000000-0000-4000-8000-00000000005c', email: 'otro@gmail.com' };
const DECK = '2059400210';
const ASSESSMENT = '2059400200';

type Q = Pick<PGlite, 'query'>;

const HOUR = 3_600_000;
const now = Date.now();
const iso = (ms: number) => new Date(ms).toISOString();

let db: PGlite;

async function state(user: { sub: string }, guid: string, phase: string, extra = '') {
  const seen = phase !== 'new';
  await db.query(
    `insert into public.card_states (user_id, note_guid, ord, deck_id, phase, interday, due, last_review, stability,
       difficulty, suspended, updated_at)
     values ($1, $2, 0, $3, $4, $5, $6, $7, $8, $9, $10, '2026-12-01T00:00:00Z')`,
    [
      user.sub,
      guid,
      DECK,
      phase,
      seen,
      seen ? iso(now - HOUR) : null,
      seen ? iso(now - 3 * 24 * HOUR) : null,
      seen ? 5 : null,
      seen ? 5 : null,
      extra === 'suspended',
    ],
  );
}

const setPriorities = (tx: Q, rows: unknown) =>
  tx.query<{ n: number }>('select public.set_card_priorities($1) as n', [JSON.stringify(rows)]);

const PRIORITIES = [
  { noteGuid: 'uno', ord: 0, priority: 1 },
  { noteGuid: 'dos', ord: 0, priority: 2 },
  { noteGuid: 'tres', ord: 0, priority: 3 },
  { noteGuid: 'tres-nueva', ord: 0, priority: 3 },
  { noteGuid: 'ninguna', ord: 0, priority: 2 },
];

/** Ana's rows once the web has sent their priorities. */
const prioritize = () => asUser(db, ANA, (tx) => setPriorities(tx, PRIORITIES));

const progress = async (tx: Q) =>
  (
    await tx.query<{
      deck_id: string;
      seen: number;
      new_suspended: number;
      seen_by_priority: number[];
      new_suspended_by_priority: number[];
    }>(
      `select deck_id, seen, new_suspended, seen_by_priority, new_suspended_by_priority
         from public.deck_progress($1)`,
      [iso(now)],
    )
  ).rows;

beforeAll(async () => {
  db = await createDatabase('users');
  await db.query('update public.access_settings set open_to_domain = true');
});

// Deleting the accounts cascades to all they have: each test starts with these people, their rows without a
// priority and no settings saved.
beforeEach(async () => {
  await db.query('delete from auth.users');
  for (const u of [ANA, BETO, OUTSIDER]) {
    await db.query(`insert into auth.users (id, email) values ($1, $2)`, [u.sub, u.email]);
  }
  await state(ANA, 'uno', 'review');
  await state(ANA, 'dos', 'review');
  await state(ANA, 'tres', 'review');
  await state(ANA, 'tres-nueva', 'new', 'suspended');
  await state(ANA, 'sin', 'review');
  await state(BETO, 'uno', 'review');
});

describe('the priorities of an assessment', () => {
  it('are none until the student chooses (the web has the default), and at least one of 1, 2 and 3', async () => {
    await asUser(db, ANA, (tx) =>
      tx.query(`insert into public.assessment_settings (deck_id) values ($1)`, [ASSESSMENT]),
    );
    const r = await asUser(db, ANA, (tx) =>
      tx.query<{ priorities: number[] | null }>(
        'select priorities from public.assessment_settings',
      ),
    );
    expect(r.rows).toEqual([{ priorities: null }]);
    for (const bad of ['{}', '{1,4}', '{0}']) {
      await expect(
        asUser(db, ANA, (tx) =>
          tx.query(`update public.assessment_settings set priorities = $1`, [bad]),
        ),
      ).rejects.toThrow(/check constraint/);
    }
    await asUser(db, ANA, (tx) =>
      tx.query(`update public.assessment_settings set priorities = '{3,1}'`),
    );
  });

  it('saving the number alone keeps the choice, and nobody else reaches it', async () => {
    // As PostgREST's upsert does: only the columns sent are set again.
    const saveNumber = (n: number) => (tx: Q) =>
      tx.query(
        `insert into public.assessment_settings (deck_id, new_per_day) values ($1, $2)
         on conflict (user_id, deck_id) do update set new_per_day = excluded.new_per_day`,
        [ASSESSMENT, n],
      );
    await asUser(db, ANA, (tx) =>
      tx.query(
        `insert into public.assessment_settings (deck_id, priorities) values ($1, '{3,1}')`,
        [ASSESSMENT],
      ),
    );
    await asUser(db, ANA, saveNumber(15));
    await asUser(db, BETO, saveNumber(5));
    await asUser(db, BETO, (tx) =>
      tx.query(`update public.assessment_settings set priorities = '{2}'`),
    );
    const r = await db.query<{ mine: boolean; new_per_day: number; priorities: number[] }>(
      `select user_id = $1 as mine, new_per_day, priorities from public.assessment_settings
        where deck_id = $2 order by mine desc`,
      [ANA.sub, ASSESSMENT],
    );
    expect(r.rows).toEqual([
      { mine: true, new_per_day: 15, priorities: [3, 1] },
      { mine: false, new_per_day: 5, priorities: [2] },
    ]);
  });
});

describe('set_card_priorities', () => {
  it('writes the priority of the student’s own rows that differ, without touching when they changed', async () => {
    expect((await prioritize()).rows[0]!.n).toBe(4);
    expect((await prioritize()).rows[0]!.n).toBe(0);
    const r = await db.query<{
      user_id: string;
      note_guid: string;
      priority: number | null;
      updated_at: Date;
    }>(
      'select user_id, note_guid, priority, updated_at from public.card_states order by user_id, note_guid',
    );
    expect(r.rows.map((x) => [x.user_id === ANA.sub, x.note_guid, x.priority])).toEqual([
      [true, 'dos', 2],
      [true, 'sin', null],
      [true, 'tres', 3],
      [true, 'tres-nueva', 3],
      [true, 'uno', 1],
      [false, 'uno', null],
    ]);
    expect(new Set(r.rows.map((x) => x.updated_at.toISOString()))).toEqual(
      new Set(['2026-12-01T00:00:00.000Z']),
    );
  });

  it('gives each row back with its priority', async () => {
    await prioritize();
    const r = await asUser(db, ANA, (tx) =>
      tx.query<{ r: { note_guid: string; priority: number | null }[] }>(
        'select public.card_states_of_decks($1) as r',
        [[DECK]],
      ),
    );
    expect(r.rows[0]!.r.map((x) => [x.note_guid, x.priority])).toEqual([
      ['dos', 2],
      ['sin', null],
      ['tres', 3],
      ['tres-nueva', 3],
      ['uno', 1],
    ]);
  });

  it('refuses another priority, a list too long, someone not allowed in and nobody', async () => {
    await expect(
      asUser(db, ANA, (tx) => setPriorities(tx, [{ noteGuid: 'uno', ord: 0, priority: 4 }])),
    ).rejects.toThrow(/invalid_priority/);
    for (const bad of [
      { noteGuid: 'uno', ord: 0, priority: '1' },
      { noteGuid: 'uno', ord: 0, priority: 2.0001 },
      { noteGuid: 'uno', ord: 0, priority: null },
      { noteGuid: 'uno', ord: 0 },
      ['uno', 0, 1],
      1,
    ]) {
      await expect(asUser(db, ANA, (tx) => setPriorities(tx, [bad]))).rejects.toThrow(
        /invalid_priority/,
      );
    }
    // A JSON number with a decimal point is not a priority, though it is worth 2.
    await expect(
      asUser(db, ANA, (tx) =>
        tx.query('select public.set_card_priorities($1)', [
          '[{"noteGuid": "uno", "ord": 0, "priority": 2.0}]',
        ]),
      ),
    ).rejects.toThrow(/invalid_priority/);
    await expect(asUser(db, ANA, (tx) => setPriorities(tx, { uno: 1 }))).rejects.toThrow(
      /too_large/,
    );
    const many = Array.from({ length: 5001 }, (_, i) => ({
      noteGuid: `n${i}`,
      ord: 0,
      priority: 1,
    }));
    await expect(asUser(db, ANA, (tx) => setPriorities(tx, many))).rejects.toThrow(/too_large/);
    await db.query('update public.access_settings set open_to_domain = false');
    try {
      await expect(asUser(db, OUTSIDER, (tx) => setPriorities(tx, []))).rejects.toThrow(
        /not_allowed/,
      );
    } finally {
      await db.query('update public.access_settings set open_to_domain = true');
    }
    await expect(asUser(db, null, (tx) => setPriorities(tx, []))).rejects.toThrow(
      /permission denied/,
    );
  });
});

describe('the counts by priority', () => {
  it('deck_progress splits the seen and the new suspended; a row without a priority is of 1', async () => {
    await prioritize();
    expect(await asUser(db, ANA, progress)).toEqual([
      {
        deck_id: DECK,
        seen: 4,
        new_suspended: 1,
        seen_by_priority: [2, 1, 1],
        new_suspended_by_priority: [0, 0, 1],
      },
    ]);
  });

  it('home_counts gives priorities 2 and 3 apart', async () => {
    await prioritize();
    const r = await asUser(db, ANA, (tx) =>
      tx.query<{ r: { decks: unknown[][]; priorities: unknown[][] } }>(
        'select public.home_counts($1, $2) as r',
        [[DECK], iso(now + 20 * HOUR)],
      ),
    );
    const { decks, priorities } = r.rows[0]!.r;
    expect(decks.map((d) => d.slice(0, 5))).toEqual([[DECK, 4, 1, 5, 1]]);
    expect(priorities.map((d) => d.slice(0, 5))).toEqual([
      [DECK, 2, 1, 0, 0],
      [DECK, 3, 1, 1, 1],
    ]);
    expect(priorities.map((d) => Number(d[5]) > 0)).toEqual([true, true]);
  });

  it('another student sees nothing of hers', async () => {
    await prioritize();
    const beto = await asUser(db, BETO, progress);
    expect(beto.map((x) => x.seen_by_priority)).toEqual([[1, 0, 0]]);
  });
});

describe('the migration on a users database with data', () => {
  it('leaves the settings already saved without a choice and the rows without a priority', async () => {
    const MIGRATION = '20261212000200_study_priorities.sql';
    const old = await createDatabase('users', [], MIGRATION);
    await old.query(`insert into auth.users (id, email) values ($1, $2)`, [ANA.sub, ANA.email]);
    await old.query(
      `insert into public.assessment_settings (user_id, deck_id, include_extras, new_per_day)
       values ($1, $2, true, 30), ($1, '41', false, null)`,
      [ANA.sub, ASSESSMENT],
    );
    await old.query(
      `insert into public.card_states (user_id, note_guid, ord, deck_id) values ($1, 'uno', 0, $2)`,
      [ANA.sub, DECK],
    );
    await applyMigration(old, 'users', MIGRATION);
    const r = await old.query<{
      deck_id: string;
      include_extras: boolean;
      new_per_day: number | null;
      priorities: number[] | null;
      priority: number | null;
    }>(
      `select s.deck_id, s.include_extras, s.new_per_day, s.priorities, c.priority
         from public.assessment_settings s, public.card_states c order by s.deck_id`,
    );
    expect(r.rows).toEqual([
      {
        deck_id: ASSESSMENT,
        include_extras: true,
        new_per_day: 30,
        priorities: null,
        priority: null,
      },
      { deck_id: '41', include_extras: false, new_per_day: null, priorities: null, priority: null },
    ]);
    await old.close();
  });
});
