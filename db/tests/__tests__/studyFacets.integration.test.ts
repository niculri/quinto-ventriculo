// The regions and sources of a gymkana each student studies, and what was seen by region and source: the choice in
// assessment_settings, each row's region and source (set_card_priorities()) and deck_progress() and home_counts().
import type { PGlite } from '@electric-sql/pglite';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { applyMigration, asUser, createDatabase } from '../pglite';

const ANA = { sub: '00000000-0000-4000-8000-00000000006a', email: 'ana@ug.uchile.cl' };
const BETO = { sub: '00000000-0000-4000-8000-00000000006b', email: 'beto@ug.uchile.cl' };
const DECK = '2059400310';
const ASSESSMENT = '2059400300';

type Q = Pick<PGlite, 'query'>;

const HOUR = 3_600_000;
const now = Date.now();
const iso = (ms: number) => new Date(ms).toISOString();

let db: PGlite;

async function state(user: { sub: string }, guid: string, phase: string, suspended = false) {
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
      suspended,
    ],
  );
}

const setPriorities = (tx: Q, rows: unknown) =>
  tx.query<{ n: number }>('select public.set_card_priorities($1) as n', [JSON.stringify(rows)]);

const FACETS = [
  { noteGuid: 'brazo', ord: 0, priority: 1, region: 'brazo', source: 'Libro' },
  { noteGuid: 'brazo-2', ord: 0, priority: 2, region: 'brazo', source: null },
  { noteGuid: 'mano', ord: 0, priority: 1, region: 'mano', source: 'Fotos' },
  { noteGuid: 'mano-nueva', ord: 0, priority: 3, region: 'mano', source: 'Fotos' },
  { noteGuid: 'fuera', ord: 0, priority: 1 },
];
const PRIORITY_ALONE = [{ noteGuid: 'brazo', ord: 0, priority: 2 }];

/** Ana's rows with their regions and sources, and «brazo» moved to priority 2 afterwards. */
async function withFacets() {
  await asUser(db, ANA, (tx) => setPriorities(tx, FACETS));
  await asUser(db, ANA, (tx) => setPriorities(tx, PRIORITY_ALONE));
}

beforeAll(async () => {
  db = await createDatabase('users');
  await db.query('update public.access_settings set open_to_domain = true');
});

// Deleting the accounts cascades to all they have: each test starts with these people, their rows without a
// facet and no settings saved.
beforeEach(async () => {
  await db.query('delete from auth.users');
  for (const u of [ANA, BETO]) {
    await db.query(`insert into auth.users (id, email) values ($1, $2)`, [u.sub, u.email]);
  }
  await state(ANA, 'brazo', 'review');
  await state(ANA, 'brazo-2', 'review');
  await state(ANA, 'mano', 'review');
  await state(ANA, 'mano-nueva', 'new', true);
  await state(ANA, 'fuera', 'review');
  await state(BETO, 'brazo', 'review');
});

describe('the regions and sources of an assessment’s gymkana', () => {
  it('are none until the student chooses, and only her own', async () => {
    await asUser(db, ANA, (tx) =>
      tx.query(`insert into public.assessment_settings (deck_id, new_per_day) values ($1, 10)`, [
        ASSESSMENT,
      ]),
    );
    const read = (user: typeof ANA) =>
      asUser(db, user, (tx) =>
        tx.query<{ regions: string[] | null; sources: string[] | null }>(
          'select regions, sources from public.assessment_settings',
        ),
      );
    expect((await read(ANA)).rows).toEqual([{ regions: null, sources: null }]);
    await asUser(db, ANA, (tx) =>
      tx.query(
        `update public.assessment_settings set regions = '{brazo}', sources = '{Libro,Fotos}'`,
      ),
    );
    // Saving the number alone, as PostgREST's upsert does, keeps the choice.
    await asUser(db, ANA, (tx) =>
      tx.query(
        `insert into public.assessment_settings (deck_id, new_per_day) values ($1, 12)
         on conflict (user_id, deck_id) do update set new_per_day = excluded.new_per_day`,
        [ASSESSMENT],
      ),
    );
    expect((await read(ANA)).rows).toEqual([{ regions: ['brazo'], sources: ['Libro', 'Fotos'] }]);
    expect((await read(BETO)).rows).toEqual([]);
    const tooMany = `{${Array.from({ length: 201 }, (_, i) => `r${i}`).join(',')}}`;
    await expect(
      asUser(db, ANA, (tx) =>
        tx.query('update public.assessment_settings set regions = $1', [tooMany]),
      ),
    ).rejects.toThrow(/check constraint/);
  });

  it('takes each one only as a text of 1 to 200 characters, and an empty list', async () => {
    await asUser(db, ANA, (tx) =>
      tx.query(`insert into public.assessment_settings (deck_id, new_per_day) values ($1, 10)`, [
        ASSESSMENT,
      ]),
    );
    const save = (column: 'regions' | 'sources', value: (string | null)[]) =>
      asUser(db, ANA, (tx) =>
        tx.query(`update public.assessment_settings set ${column} = $1`, [value]),
      );
    for (const column of ['regions', 'sources'] as const) {
      for (const bad of [
        [''],
        ['brazo', ''],
        ['x'.repeat(201)],
        ['brazo', null],
        [null],
        ['bra\u001fzo'],
      ]) {
        await expect(save(column, bad), JSON.stringify(bad)).rejects.toThrow(/check constraint/);
      }
      for (const good of [[], ['ñ'.repeat(200)], ['Cuello, cara y órbita', 'mano']]) {
        await save(column, good);
      }
    }
  });
});

describe('set_card_priorities with regions and sources', () => {
  it('writes them with the priority, and leaves a key it does not get as it is', async () => {
    expect((await asUser(db, ANA, (tx) => setPriorities(tx, FACETS))).rows[0]!.n).toBe(5);
    expect((await asUser(db, ANA, (tx) => setPriorities(tx, FACETS))).rows[0]!.n).toBe(0);
    // Only the priority: the region stays.
    await asUser(db, ANA, (tx) => setPriorities(tx, PRIORITY_ALONE));
    const r = await db.query<{
      mine: boolean;
      note_guid: string;
      priority: number | null;
      region: string | null;
      source: string | null;
      updated_at: Date;
    }>(
      `select user_id = $1 as mine, note_guid, priority, region, source, updated_at from public.card_states
        order by mine desc, note_guid`,
      [ANA.sub],
    );
    expect(r.rows.map((x) => [x.mine, x.note_guid, x.priority, x.region, x.source])).toEqual([
      [true, 'brazo', 2, 'brazo', 'Libro'],
      [true, 'brazo-2', 2, 'brazo', null],
      [true, 'fuera', 1, null, null],
      [true, 'mano', 1, 'mano', 'Fotos'],
      [true, 'mano-nueva', 3, 'mano', 'Fotos'],
      [false, 'brazo', null, null, null],
    ]);
    expect(new Set(r.rows.map((x) => x.updated_at.toISOString()))).toEqual(
      new Set(['2026-12-01T00:00:00.000Z']),
    );
  });

  it('refuses a region or a source that is not a short text', async () => {
    for (const bad of [
      { noteGuid: 'brazo', ord: 0, priority: 1, region: 3 },
      { noteGuid: 'brazo', ord: 0, priority: 1, source: '' },
      { noteGuid: 'brazo', ord: 0, priority: 1, region: 'x'.repeat(201) },
      { noteGuid: 'brazo', ord: 0, priority: 1, source: ['Libro'] },
    ]) {
      await expect(asUser(db, ANA, (tx) => setPriorities(tx, [bad]))).rejects.toThrow(
        /invalid_facet/,
      );
    }
  });
});

describe('the counts by region and source', () => {
  it('deck_progress splits the rows with one, by priority', async () => {
    await withFacets();
    const r = await asUser(db, ANA, (tx) =>
      tx.query<{ seen: number; by_facet: unknown[] }>(
        'select seen, by_facet from public.deck_progress($1)',
        [iso(now)],
      ),
    );
    expect(r.rows).toEqual([
      {
        seen: 4,
        by_facet: [
          ['brazo', null, 2, 1, 0],
          ['brazo', 'Libro', 2, 1, 0],
          ['mano', 'Fotos', 1, 1, 0],
          ['mano', 'Fotos', 3, 0, 1],
        ],
      },
    ]);
  });

  it('home_counts gives them under `facets`', async () => {
    await withFacets();
    const r = await asUser(db, ANA, (tx) =>
      tx.query<{ r: { facets: unknown[][] } }>('select public.home_counts($1, $2) as r', [
        [DECK],
        iso(now + 20 * HOUR),
      ]),
    );
    const { facets } = r.rows[0]!.r;
    expect(facets.map((d) => d.slice(0, 7))).toEqual([
      [DECK, 'brazo', null, 2, 1, 0, 0],
      [DECK, 'brazo', 'Libro', 2, 1, 0, 0],
      [DECK, 'mano', 'Fotos', 1, 1, 0, 0],
      [DECK, 'mano', 'Fotos', 3, 0, 1, 1],
    ]);
    expect(Number(facets[0]![7]) > 0).toBe(true);
  });

  it('another student has none', async () => {
    await withFacets();
    const r = await asUser(db, BETO, (tx) =>
      tx.query<{ by_facet: unknown }>('select by_facet from public.deck_progress($1)', [iso(now)]),
    );
    expect(r.rows).toEqual([{ by_facet: null }]);
  });
});

describe('the migration on a users database with data', () => {
  it('leaves the settings without a choice and the rows without a region or a source', async () => {
    const MIGRATION = '20261212000500_study_facets.sql';
    const old = await createDatabase('users', [], MIGRATION);
    await old.query(`insert into auth.users (id, email) values ($1, $2)`, [ANA.sub, ANA.email]);
    await old.query(
      `insert into public.assessment_settings (user_id, deck_id, new_per_day, priorities)
       values ($1, $2, 30, '{1}')`,
      [ANA.sub, ASSESSMENT],
    );
    await old.query(
      `insert into public.card_states (user_id, note_guid, ord, deck_id, priority) values ($1, 'uno', 0, $2, 2)`,
      [ANA.sub, DECK],
    );
    await applyMigration(old, 'users', MIGRATION);
    const r = await old.query(
      `select s.new_per_day, s.priorities, s.regions, s.sources, c.priority, c.region, c.source
         from public.assessment_settings s, public.card_states c`,
    );
    expect(r.rows).toEqual([
      {
        new_per_day: 30,
        priorities: [1],
        regions: null,
        sources: null,
        priority: 2,
        region: null,
        source: null,
      },
    ]);
    await old.close();
  });
});
