// The student's rows and functions asked to PostgREST and to Postgres itself, on the same database: one answer.
import { beforeAll, describe, expect, it } from 'vitest';
import type { PGlite } from '@qv/db/testing';
import { createDatabase } from '@qv/db/testing';
import { postgrestFetch, signIn } from '@qv/db/postgrest';
import type { Person } from '@qv/db/postgrest';
import { STUDENT_FUNCTIONS, STUDENT_ROWS } from '@qv/schema/user';
import type { StudentRowsArgs, StudentRowsName } from '@qv/schema/user';
import type { StudentAnswer, StudentCaller, StudentData } from '../../ports/studentData';
import { connectionsTo } from '../../test/connections';
import { tokenOf } from '../../test/studentDataApp';
import { databaseOf } from '../postgres/call';
import { postgresStudentData } from '../postgres/studentData';
import { supabaseStudentData } from '../supabase/studentData';

let db: PGlite;
let ana: Person;
let beto: Person;
let sides: Record<'postgres' | 'postgrest', StudentData>;

beforeAll(async () => {
  db = await createDatabase('users');
  ana = await signIn(db, 'ana@ug.uchile.cl');
  beto = await signIn(db, 'beto@ug.uchile.cl');
  let who = ana;
  const rest = postgrestFetch(db, () => who);
  sides = {
    postgres: postgresStudentData(databaseOf(connectionsTo(db).connections)),
    postgrest: supabaseStudentData({
      supabaseUrl: 'https://users.example.test/',
      publishableKey: 'publishable',
      fetch: (input, init) => {
        const token = new Headers(init?.headers).get('Authorization')!.slice('Bearer '.length);
        who = token === tokenOf(ana) ? ana : beto;
        return rest(input, init);
      },
    }),
  };
  await material(ana);
}, 60_000);

const caller = (who: Person): StudentCaller => ({ token: tokenOf(who) });

async function read(answer: StudentAnswer): Promise<unknown> {
  if (!answer.ok) return answer;
  return JSON.parse(await new Response(answer.body).text()) as unknown;
}

const at = (minute: number) => `2026-11-02T10:${String(minute).padStart(2, '0')}:00+00:00`;

/** Everything a student may have, written as the site's own functions would. */
async function material(who: Person) {
  await db.query(
    `insert into public.card_states (user_id, note_guid, ord, deck_id, phase, interday, due, last_review)
     select $1, 'n' || lpad(i::text, 4, '0'), 0, '1001', 'review', true, $2, $2 from generate_series(1, 1203) i`,
    [who.sub, at(0)],
  );
  await db.query(
    `insert into public.review_log (user_id, note_guid, ord, deck_id, action, rating, queue_before, phase_before, phase_after, reviewed_at)
     values ($1, 'n0001', 0, '1001', 'answer', 3, 'new', 'new', 'review', $2),
            ($1, 'n0002', 0, '1002', 'answer', 1, 'review', 'review', 'relearning', $3)`,
    [who.sub, at(1), at(2)],
  );
  await db.query(
    'insert into public.card_sync (user_id, synced_to, repair_from) values ($1, 7, 5)',
    [who.sub],
  );
  await db.query(
    `insert into public.quiz_progress (user_id, quiz_id, section_id, preferences, round)
     values ($1, 'q', 's', '{"a": [1]}', null)`,
    [who.sub],
  );
  await db.query(
    `insert into public.quiz_rounds (user_id, id, quiz_id, section_id, origin, question_count, shuffled, shuffle_options, answered, correct, started_at, updated_at)
     select $1, ('00000000-0000-4000-8000-00000000000' || i)::uuid, 'q', 's', 'cover', 9, false, false, least(i, 2), least(i, 1),
            $2::timestamptz + i * interval '1 minute', $2::timestamptz + i * interval '1 minute' from generate_series(0, 3) i`,
    [who.sub, at(0)],
  );
  await db.query(
    `insert into public.quiz_answers (user_id, round_id, quiz_id, section_id, question_id, position, correct, answered_at)
     select $1, '00000000-0000-4000-8000-000000000003', 'q', 's', 'T-' || i, i, i = 0, $2::timestamptz + (i / 2) * interval '1 minute'
       from generate_series(0, 3) i`,
    [who.sub, at(4)],
  );
  await db.query('insert into public.news_reads (user_id, seen_until) values ($1, $2)', [
    who.sub,
    at(3),
  ]);
}

const PRESET = { name: 'Mío', replaces: null, config: { newPerDay: 10 } };
const SETTING = {
  deck_id: '1001',
  new_per_day: 20,
  exam_date: '2026-12-10',
  final_review_days: 3,
  exam_date_set_at: at(0),
};

const READS: { [N in StudentRowsName]?: StudentRowsArgs<N> } = {
  read_presets: {},
  read_deck_settings: {},
  read_deck_activations: {},
  read_preferences: {},
  read_assessment_settings: {},
  read_cards: {},
  read_card_log: { note_guid: 'n0001', ord: 0 },
  read_ratings: { since: at(0), until: at(2) },
  read_answers: { since: at(0) },
  read_card_sync: {},
  read_quiz_progress: { quiz_id: 'q' },
  read_open_rounds: { limit: 5 },
  read_quiz_rounds: { quiz_id: 'q', section_id: 's', limit: 5 },
  read_quiz_answers: { quiz_id: 'q', section_id: 's', limit: 5 },
  read_news_seen: {},
};

const ask = (data: StudentData, who: Person, name: string, args: object) =>
  data.rows(caller(who), name as StudentRowsName, args as never).then(read);

describe('the rows of a student', () => {
  it('both save the same, each over what the other left', async () => {
    const ids: string[] = [];
    for (const [side, data] of Object.entries(sides)) {
      const [saved] = (await ask(data, ana, 'save_preset', PRESET)) as { id: string }[];
      expect(saved, side).toMatchObject(PRESET);
      ids.push(saved!.id);
      const [renamed] = (await ask(data, ana, 'save_preset', {
        ...PRESET,
        id: ids[0],
        name: side,
      })) as { id: string; name: string }[];
      expect(renamed, side).toMatchObject({ id: ids[0], name: side });
      const writes: [string, object][] = [
        ['save_deck_setting', { deck_id: '1001', preset_id: ids[0], author_preset: null }],
        ['save_deck_setting', { deck_id: '1002', preset_id: null, author_preset: side }],
        ['delete_deck_setting', { deck_id: '1001' }],
        ['save_deck_activations', { decks: [{ deck_id: '1001', active: side === 'postgres' }] }],
        ['save_assessment_setting', { ...SETTING, priorities: [1, 3], regions: ['Cuello'] }],
        ['save_assessment_setting', { ...SETTING, new_per_day: null }],
      ];
      for (const [name, args] of writes) expect(await ask(data, ana, name, args), name).toBeNull();
      expect(await ask(data, ana, 'read_deck_settings', {})).toEqual([
        { deck_id: '1002', preset_id: null, author_preset: side },
      ]);
      expect(await ask(data, ana, 'read_deck_activations', {})).toEqual([
        { deck_id: '1001', active: side === 'postgres' },
      ]);
      // What a save does not bring stays as it was.
      expect(await ask(data, ana, 'read_assessment_settings', {})).toEqual([
        { ...SETTING, new_per_day: null, priorities: [1, 3], regions: ['Cuello'], sources: null },
      ]);
    }
    expect(await ask(sides.postgres, ana, 'delete_preset', { id: ids[0] })).toBeNull();
    expect(await ask(sides.postgrest, ana, 'delete_preset', { id: ids[1] })).toBeNull();
    // One that is not there is no failure: nothing to delete, and nothing saved.
    expect(await ask(sides.postgres, ana, 'delete_preset', { id: ids[0] })).toBeNull();
    for (const data of Object.values(sides)) {
      expect(await ask(data, ana, 'save_preset', { ...PRESET, id: ids[0] })).toEqual([]);
    }
  });

  it('both read the same, as the contract says, and nobody else’s', async () => {
    await sides.postgres.call(caller(ana), 'save_study_preferences', { p: { fourButtons: true } });
    for (const [name, args] of [
      ['save_preset', { ...PRESET, name: 'Para leer' }],
      ['save_deck_setting', { deck_id: '1002', preset_id: null, author_preset: 'Default' }],
      ['save_deck_activations', { decks: [{ deck_id: '1001', active: true }] }],
      ['save_assessment_setting', SETTING],
    ] as const)
      await ask(sides.postgres, ana, name, args);
    expect(Object.keys(READS).sort()).toEqual(
      Object.keys(STUDENT_ROWS)
        .filter((n) => n.startsWith('read_'))
        .sort(),
    );
    for (const [name, args] of Object.entries(READS)) {
      const mine = await ask(sides.postgres, ana, name, args);
      expect(await ask(sides.postgrest, ana, name, args), name).toEqual(mine);
      STUDENT_ROWS[name as StudentRowsName].returns.parse(mine);
      expect(mine, name).not.toEqual([]);
      for (const data of Object.values(sides))
        expect(await ask(data, beto, name, args)).toEqual([]);
    }
    // The latest first, only the rounds with an answer, and no more than asked for.
    const some = await ask(sides.postgrest, ana, 'read_quiz_rounds', {
      quiz_id: 'q',
      section_id: 's',
      limit: 2,
    });
    expect((some as { id: string }[]).map((r) => r.id.at(-1))).toEqual(['3', '2']);
    const cards = (await ask(sides.postgrest, ana, 'read_cards', {})) as { note_guid: string }[];
    expect([cards.length, cards[0]!.note_guid, cards.at(-1)!.note_guid]).toEqual([
      1203,
      'n0001',
      'n1203',
    ]);
  });
});

it('the ratings without an end are all those since', async () => {
  for (const data of Object.values(sides)) {
    const rated = (await ask(data, ana, 'read_ratings', { since: at(1) })) as { rating: number }[];
    expect(rated.map((r) => r.rating)).toEqual([3, 1]);
  }
});

it('a function that gives a list of values, and not of rows, gives them alone', async () => {
  await db.exec(
    `create function public.three() returns setof int language sql as 'select generate_series(1, 3)';
     grant execute on function public.three() to authenticated`,
  );
  const said = await databaseOf(connectionsTo(db).connections).call(
    { role: 'authenticated' },
    'public',
    'three',
    {},
  );
  expect(JSON.parse(said)).toEqual([1, 2, 3]);
});

describe('the functions of a session', () => {
  it('every one of the list exists', async () => {
    const { rows } = await db.query<{ name: string }>(
      `select proname as name from pg_proc where pronamespace = 'public'::regnamespace and proname = any($1)`,
      [STUDENT_FUNCTIONS],
    );
    expect([...new Set(rows.map((r) => r.name))].sort()).toEqual([...STUDENT_FUNCTIONS].sort());
  });

  it('both give the same: a list of rows, a value, JSON and nothing', async () => {
    const cards = [{ noteGuid: 'n0003', ord: 0, deckId: '1001' }];
    const calls: [(typeof STUDENT_FUNCTIONS)[number], object][] = [
      ['answered_decks', {}],
      ['deck_progress', { day_start: at(0) }],
      ['first_answers_since', { since: at(0) }],
      ['median_answer_ms', {}],
      ['is_admin', {}],
      ['card_states_of_decks', { p_deck_ids: ['1001'] }],
      ['home_counts', { p_deck_ids: ['1001'], p_until: at(5), p_decay: { '1001': 0.9 } }],
      ['suspend_cards', { cards, note: false }],
      ['set_flag', { card: cards[0], flag: 2 }],
    ];
    for (const [fn, args] of calls) {
      const [one, other] = [
        await read(await sides.postgres.call(caller(ana), fn, args)),
        await read(await sides.postgrest.call(caller(ana), fn, args)),
      ];
      expect(one, fn).not.toMatchObject({ ok: false });
      expect(other, fn).toEqual(one);
    }
    // It says how many cards it changed: each side, a card of its own.
    for (const [i, data] of Object.values(sides).entries()) {
      const p = [{ noteGuid: `n000${String(4 + i)}`, ord: 0, priority: 2 }];
      expect(await read(await data.call(caller(ana), 'set_card_priorities', { p }))).toBe(1);
    }
    expect(await read(await sides.postgres.call(caller(ana), 'answered_decks', {}))).toEqual([
      { deck_id: '1001' },
    ]);
  });

  it('both refuse with the database’s own words', async () => {
    for (const data of Object.values(sides)) {
      expect(await data.call(caller(beto), 'admin_access_report', {})).toMatchObject({
        ok: false,
        status: 403,
        error: { code: '42501' },
      });
      expect(
        await data.call(caller(ana), 'save_study_preferences', { p: { nothing: 1 } }),
      ).toMatchObject({
        ok: false,
        status: 400,
        error: { code: '22023' },
      });
      expect(await data.call(caller(ana), 'is_admin', { other: 1 })).toMatchObject({
        ok: false,
        status: 404,
      });
    }
  });

  it('the database hears up to which change the page has its cards', async ({ onTestFinished }) => {
    onTestFinished(async () => {
      await db.query(`delete from public.card_states where note_guid like 'new-%'`);
    });
    for (const [i, data] of Object.values(sides).entries()) {
      const card = { noteGuid: `new-${String(i)}`, ord: 0, deckId: '1001' };
      await db.query('update public.card_sync set repair_from = null where user_id = $1', [
        ana.sub,
      ]);
      await data.call({ ...caller(ana), cardSync: '4' }, 'set_flag', { card, flag: 1 });
      const sync = await ask(sides.postgres, ana, 'read_card_sync', {});
      expect(sync).toEqual([{ synced_to: 7, repair_from: 4 }]);
    }
  });
});
