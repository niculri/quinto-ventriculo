// Each student's usage events through record_activity(): only after the privacy policy, within the daily limit, in the
// download and gone with the account; the administrator only gets the atlas' totals.
import { describe, expect, it } from 'vitest';
import { ACTIVITY_LIMITS, LEGAL_VERSIONS } from '@qv/schema/constants';
import type { PGlite } from '../pglite';
import { OWNER_EMAIL, asUser, closeAfterEachTest } from '../pglite';
import { callAs, signIn, usersDatabaseWith } from '../helpers/users';
import type { SignedIn } from '../helpers/users';

closeAfterEachTest();

const ANA = { sub: '11111111-1111-4111-8111-1111111111a1', email: 'ana@ug.uchile.cl' };
const LUIS = { sub: '11111111-1111-4111-8111-1111111111b2', email: 'luis@ug.uchile.cl' };
const OWNER = { sub: '11111111-1111-4111-8111-1111111111c3', email: OWNER_EMAIL };
const VISIT = '22222222-2222-4222-8222-222222222222';

const now = () => new Date().toISOString();
const page = (path = '/semesters/2') => ({ kind: 'page_view', at: now(), device: 'phone', path });
const search = (results = 12) => ({
  kind: 'atlas_search',
  at: now(),
  device: 'computer',
  books: ['netter'],
  results,
});
const plate = (id = 'netter:s-196') => ({
  kind: 'plate_open',
  at: now(),
  device: 'tablet',
  plate: id,
});
const reading = (seconds = 95) => ({
  kind: 'note_read',
  at: now(),
  device: 'computer',
  note: 'nucleo-celular',
  visit: VISIT,
  seconds,
});
const session = (final = false, finished = false) => ({
  kind: 'study_session',
  at: now(),
  device: 'phone',
  deck: '2059400110',
  visit: VISIT,
  cards: 20,
  seconds: 600,
  final,
  finished,
});

let db: PGlite;

const record = (who: SignedIn | null, events: unknown[]) =>
  callAs<number>(db, who, 'select public.record_activity($1::jsonb) as r', [
    JSON.stringify({ events }),
  ]);

const accept = (who: SignedIn, privacy: string = LEGAL_VERSIONS.privacy.version) =>
  asUser(db, who, (tx) =>
    tx.query('select public.accept_legal($1, $2)', [LEGAL_VERSIONS.terms.version, privacy]),
  );

async function rows() {
  const r = await db.query<{ user_id: string; kind: string }>(
    'select user_id, kind from public.activity_events order by id',
  );
  return r.rows;
}

async function student(who = ANA) {
  db = await usersDatabaseWith([ANA, LUIS, OWNER]);
  const signed = await signIn(db, who);
  await accept(signed);
  return signed;
}

describe('record_activity', () => {
  it('keeps each kind of event with its fields, never what was searched', async () => {
    const ana = await student();
    const events = [page(), reading(), session(), search(0), plate(), session(true, true)];
    expect(await record(ana, events)).toBe(6);
    const r = await db.query(
      `select kind, device, path, target, visit, seconds, cards, final_review, finished, books, results
         from public.activity_events order by id`,
    );
    expect(r.rows).toEqual([
      {
        kind: 'page_view',
        device: 'phone',
        path: '/semesters/2',
        target: null,
        visit: null,
        seconds: null,
        cards: null,
        final_review: null,
        finished: null,
        books: null,
        results: null,
      },
      {
        kind: 'note_read',
        device: 'computer',
        path: null,
        target: 'nucleo-celular',
        visit: VISIT,
        seconds: 95,
        cards: null,
        final_review: null,
        finished: null,
        books: null,
        results: null,
      },
      {
        kind: 'study_session',
        device: 'phone',
        path: null,
        target: '2059400110',
        visit: VISIT,
        seconds: 600,
        cards: 20,
        final_review: false,
        finished: false,
        books: null,
        results: null,
      },
      {
        kind: 'atlas_search',
        device: 'computer',
        path: null,
        target: null,
        visit: null,
        seconds: null,
        cards: null,
        final_review: null,
        finished: null,
        books: ['netter'],
        results: 0,
      },
      {
        kind: 'plate_open',
        device: 'tablet',
        path: null,
        target: 'netter:s-196',
        visit: null,
        seconds: null,
        cards: null,
        final_review: null,
        finished: null,
        books: null,
        results: null,
      },
      {
        kind: 'study_session',
        device: 'phone',
        path: null,
        target: '2059400110',
        visit: VISIT,
        seconds: 600,
        cards: 20,
        final_review: true,
        finished: true,
        books: null,
        results: null,
      },
    ]);
  });

  it('keeps nothing without the privacy policy that announces it accepted', async () => {
    db = await usersDatabaseWith([ANA]);
    const ana = await signIn(db, ANA);
    expect(await record(ana, [page()])).toBe(0);
    await accept(ana, '6');
    expect(await record(ana, [page()])).toBe(0);
    await accept(ana, ACTIVITY_LIMITS.privacyFrom);
    expect(await record(ana, [page()])).toBe(1);
    await accept(ana, '12.1');
    expect(await record(ana, [page()])).toBe(1);
  });

  it('the privacy policy in force is the one that announces it', () => {
    expect(Number(LEGAL_VERSIONS.privacy.version)).toBeGreaterThanOrEqual(
      Number(ACTIVITY_LIMITS.privacyFrom),
    );
  });

  it('refuses whoever has no open session or is not allowed', async () => {
    const ana = await student();
    await expect(record(null, [page()])).rejects.toThrow(/permission denied/);
    await expect(record({ ...ana, session_id: VISIT }, [page()])).rejects.toThrow(/not_allowed/);
    await db.query('update public.access_settings set open_to_domain = false');
    await expect(record(ana, [page()])).rejects.toThrow(/not_allowed/);
    expect(await rows()).toEqual([]);
  });

  it.each([
    ['no events', []],
    ['too many events', Array.from({ length: ACTIVITY_LIMITS.perCall + 1 }, () => page())],
    ['an event that is not an object', ['page']],
    ['an unknown kind', [{ ...page(), kind: 'quiz_round' }]],
    ['a key of another kind', [{ ...page(), seconds: 3 }]],
    ['a missing key', [{ kind: 'plate_open', at: now(), device: 'phone' }]],
    ['a number as text', [{ ...reading(), seconds: '95' }]],
    ['a path with its query', [page('/plates?q=x')]],
    ['a relative path', [page('plates')]],
    ['a long path', [page(`/${'a'.repeat(300)}`)]],
    ['an unknown device', [{ ...page(), device: 'watch' }]],
    ['negative seconds', [reading(-1)]],
    ['more than a day of seconds', [reading(86_401)]],
    ['a note that is not a slug', [{ ...reading(), note: 'Nota Uno' }]],
    ['a deck that is not a number', [{ ...session(), deck: 'x' }]],
    ['a session without its end', [{ ...session(), finished: undefined }]],
    ['a final review that is not true or false', [{ ...session(), final: 'yes' }]],
    ['the final review on another kind', [{ ...reading(), final: true }]],
    ['a plate without its book', [plate('s-196')]],
    ['a book that is not a slug', [{ ...search(), books: ['Netter 8'] }]],
    ['a book that is not text', [{ ...search(), books: [3] }]],
    ['too many books', [{ ...search(), books: Array.from({ length: 21 }, (_, i) => `b${i}`) }]],
    ['a visit that is not a uuid', [{ ...reading(), visit: 'x' }]],
    ['a date that is not one', [{ ...page(), at: 'ayer' }]],
  ])('refuses the whole batch with %s', async (_, events) => {
    const ana = await student();
    const batch = events.length ? [page(), ...events] : [];
    await expect(record(ana, batch)).rejects.toThrow(/record_activity/);
    expect(await rows()).toEqual([]);
  });

  it('refuses a batch that is not an object with a list', async () => {
    const ana = await student();
    for (const p of [[page()], { events: page() }, 'x']) {
      await expect(
        callAs(db, ana, 'select public.record_activity($1::jsonb) as r', [JSON.stringify(p)]),
      ).rejects.toThrow(/record_activity/);
    }
  });

  it('keeps the moment between an hour ago and now', async () => {
    const ana = await student();
    await record(ana, [
      { ...page(), at: '2020-01-01T00:00:00Z' },
      { ...page(), at: '2999-01-01T00:00:00Z' },
    ]);
    const r = await db.query<{ ago: number }>(
      `select round(extract(epoch from now() - occurred_at) / 60)::int as ago
         from public.activity_events order by id`,
    );
    expect(r.rows).toEqual([{ ago: 60 }, { ago: 0 }]);
  });

  it('past the daily limit keeps only what fits, and says how many', async () => {
    const ana = await student();
    await db.query(
      `insert into public.activity_events (user_id, kind, occurred_at, device, path)
       select $1, 'page_view', now() - interval '2 hours', 'phone', '/'
         from generate_series(1, $2)`,
      [ana.sub, ACTIVITY_LIMITS.perDay - 2],
    );
    await db.query(
      `insert into public.activity_events (user_id, kind, occurred_at, device, path)
       values ($1, 'page_view', now() - interval '25 hours', 'phone', '/')`,
      [ana.sub],
    );
    expect(await record(ana, [page('/a'), page('/b'), page('/c')])).toBe(2);
    expect(await record(ana, [page('/d')])).toBe(0);
    const r = await db.query<{ path: string }>(
      `select path from public.activity_events where path <> '/' order by id`,
    );
    expect(r.rows.map((x) => x.path)).toEqual(['/a', '/b']);
    const luis = await signIn(db, LUIS);
    await accept(luis);
    expect(await record(luis, [page()])).toBe(1);
  });

  it('the limits are the ones of ACTIVITY_LIMITS', async () => {
    db = await usersDatabaseWith([]);
    const r = await db.query<{ l: unknown }>('select public.activity_limits() as l');
    expect(r.rows[0]!.l).toEqual({
      per_call: ACTIVITY_LIMITS.perCall,
      per_day: ACTIVITY_LIMITS.perDay,
      privacy_from: ACTIVITY_LIMITS.privacyFrom,
    });
  });
});

describe('the table itself', () => {
  it('a student can neither read nor write it by hand', async () => {
    const ana = await student();
    await record(ana, [page()]);
    await expect(
      asUser(db, ana, (tx) => tx.query('select * from public.activity_events')),
    ).rejects.toThrow(/permission denied/);
    await expect(
      asUser(db, ana, (tx) =>
        tx.query(
          `insert into public.activity_events (user_id, kind, occurred_at, device, path)
           values ($1, 'page_view', now(), 'phone', '/')`,
          [ana.sub],
        ),
      ),
    ).rejects.toThrow(/permission denied/);
    await expect(
      asUser(db, ana, (tx) => tx.query('delete from public.activity_events')),
    ).rejects.toThrow(/permission denied/);
    await expect(callAs(db, ana, 'select public.activity_limits() as r')).rejects.toThrow(
      /permission denied/,
    );
  });

  it('goes in the student’s download, with only their own events', async () => {
    const ana = await student();
    const luis = await signIn(db, LUIS);
    await accept(luis);
    await record(ana, [page(), search()]);
    await record(luis, [plate()]);
    const data = await callAs<{ tables: { activity_events: { kind: string; user_id: string }[] } }>(
      db,
      ana,
      'select public.export_my_data() as r',
    );
    expect(data.tables.activity_events.map((e) => [e.kind, e.user_id])).toEqual([
      ['page_view', ANA.sub],
      ['atlas_search', ANA.sub],
    ]);
  });

  it('goes away with the account', async () => {
    const ana = await student();
    const luis = await signIn(db, LUIS);
    await accept(luis);
    await record(ana, [page()]);
    await record(luis, [page()]);
    await db.query('delete from auth.users where id = $1', [ana.sub]);
    expect(await rows()).toEqual([{ user_id: LUIS.sub, kind: 'page_view' }]);
  });
});

describe('admin_atlas_usage', () => {
  const atlas = (who: SignedIn | null) =>
    callAs<{
      today: string;
      last_7: { searches: number; plates_opened: number; students: number };
      last_30: { searches: number; plates_opened: number; students: number };
    }>(db, who, 'select public.admin_atlas_usage() as r');

  it('counts searches, plates opened and different students of the last 7 and 30 days', async () => {
    const ana = await student();
    const luis = await signIn(db, LUIS);
    const owner = await signIn(db, OWNER);
    await accept(luis);
    expect(await atlas(owner)).toMatchObject({
      last_7: { searches: 0, plates_opened: 0, students: 0 },
      last_30: { searches: 0, plates_opened: 0, students: 0 },
    });
    await record(ana, [search(), search(), plate(), page()]);
    await record(luis, [page(), reading()]);
    await db.query(
      `insert into public.activity_events (user_id, kind, occurred_at, device, target)
       values ($1, 'plate_open', now() - interval '10 days', 'phone', 'netter:s-1')`,
      [LUIS.sub],
    );
    await db.query(
      `insert into public.activity_events (user_id, kind, occurred_at, device, books, results)
       values ($1, 'atlas_search', now() - interval '40 days', 'phone', '{}', 1)`,
      [LUIS.sub],
    );
    const r = await atlas(owner);
    expect(r.today).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(r.last_7).toEqual({ searches: 2, plates_opened: 1, students: 1 });
    expect(r.last_30).toEqual({ searches: 2, plates_opened: 2, students: 2 });
  });

  it('is only for an administrator with an open session', async () => {
    const ana = await student();
    const owner = await signIn(db, OWNER);
    await expect(atlas(null)).rejects.toThrow(/permission denied/);
    await expect(atlas(ana)).rejects.toThrow(/admin_only/);
    await expect(atlas({ ...owner, session_id: VISIT })).rejects.toThrow(/session_closed/);
  });
});
