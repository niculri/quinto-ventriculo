// What the API asks the users' database as the student, and what it keeps there itself, on a real one (PGlite).
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { SignJWT } from 'jose';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PGlite } from '@qv/db/testing';
import { OWNER_EMAIL, createDatabase } from '@qv/db/testing';
import { LEGAL_VERSIONS } from '@qv/schema';
import { connectionsTo } from '../../../test/connections';
import { jobsHandler } from '../../../node/jobs';
import { databaseOf } from '../call';
import type { Database } from '../call';
import {
  postgresAccessAuditReader,
  postgresDailyFigures,
  postgresErrorsReader,
  postgresEventLog,
  postgresOpensReader,
  postgresReportResolver,
  postgresUsageStore,
} from '../usageEvents';
import { postgresTraffic, postgresTrafficReader } from '../traffic';
import {
  asStudent,
  postgresAccessChecker,
  postgresAdminChecker,
  postgresCardQuality,
  postgresUsageSnapshots,
  postgresUsageStats,
} from '../users';

const MIGRATIONS = join(import.meta.dirname, '../../../../../../db/users/aws');
const OWNER = '00000000-0000-4000-8000-0000000000a1';
const SESSION = '00000000-0000-4000-8000-0000000000b1';
const TERMS = [LEGAL_VERSIONS.terms.version, LEGAL_VERSIONS.privacy.version];

let db: PGlite;
let users: Database;
let content: Database;
let contentDb: PGlite;

beforeAll(async () => {
  db = await createDatabase('users');
  for (const file of readdirSync(MIGRATIONS).sort())
    await db.exec(readFileSync(join(MIGRATIONS, file), 'utf8'));
  await db.query('insert into auth.users (id, email) values ($1, $2)', [OWNER, OWNER_EMAIL]);
  await db.query('insert into auth.sessions (id, user_id) values ($1, $2)', [SESSION, OWNER]);
  users = databaseOf(connectionsTo(db).connections);
  contentDb = await createDatabase('content');
  content = databaseOf(connectionsTo(contentDb).connections);
});

afterEach(() => {
  vi.restoreAllMocks();
});

const token = (claims: object) =>
  new SignJWT({ role: 'authenticated', ...claims })
    .setProtectedHeader({ alg: 'HS256' })
    .sign(new TextEncoder().encode('only-for-the-tests-0123456789abcdef'));
const owner = () => token({ sub: OWNER, email: OWNER_EMAIL, session_id: SESSION });

describe('the student of the session', () => {
  it('enters once invited, signed in and with the terms accepted', async () => {
    const access = postgresAccessChecker(asStudent(users));
    const mine = await owner();
    expect(await access.check(mine)).toBe('not_accepted');
    await db.query(
      'insert into public.legal_acceptances (user_id, terms_version, privacy_version) values ($1, $2, $3)',
      [OWNER, ...TERMS],
    );
    expect(await access.check(mine)).toBe('allowed');
    const stranger = await token({ sub: SESSION, email: 'nadie@ug.uchile.cl' });
    expect(await access.check(stranger)).toBe('denied');
    expect(await access.check(await token({ sub: OWNER, email: OWNER_EMAIL }))).toBe('signed_out');
  });

  it('is asked again after half a minute, and not before', async () => {
    let now = 0;
    const ask = vi.fn(() => Promise.resolve<unknown>('allowed'));
    const access = postgresAccessChecker(ask, () => now);
    for (const [at, times] of [
      [0, 1],
      [29_999, 1],
      [30_000, 2],
    ] as const) {
      now = at;
      expect(await access.check('t')).toBe('allowed');
      expect(ask).toHaveBeenCalledTimes(times);
    }
    for (let i = 0; i < 2001; i++) await access.check(`t${String(i)}`);
    const before = ask.mock.calls.length;
    await access.check('t');
    expect(ask).toHaveBeenCalledTimes(before + 1);
  });

  it('does not enter when it cannot be known', async () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const down = () => Promise.reject(new Error('down'));
    expect(await postgresAccessChecker(down).check('t')).toBe('unknown');
    expect(await postgresAccessChecker(() => Promise.resolve('other')).check('t')).toBe('unknown');
    const admins = postgresAdminChecker(down);
    expect(await admins.isAdmin('t')).toBe(false);
    expect(await admins.isAdminNow!('t')).toBeNull();
    expect(logged).toHaveBeenCalledTimes(4);
  });

  it('is an administrator or not, remembered for the reads', async () => {
    const ask = vi.fn(asStudent(users));
    const admins = postgresAdminChecker(ask);
    const mine = await owner();
    expect([await admins.isAdmin(mine), await admins.isAdmin(mine)]).toEqual([true, true]);
    expect(ask).toHaveBeenCalledTimes(1);
    expect(await admins.isAdminNow!(await token({ sub: SESSION, email: 'x@ug.uchile.cl' }))).toBe(
      false,
    );
  });

  it('gets the figures of the panel, and nobody else', async () => {
    const ask = asStudent(users);
    const mine = await owner();
    const groups = { decks: {}, quizzes: {} };
    const stats = postgresUsageStats(ask);
    expect(await stats.stats(mine, groups)).toBeTypeOf('object');
    expect(await stats.atlas(mine)).toBeTypeOf('object');
    expect(await stats.activity(mine)).toBeTypeOf('object');
    const snapshots = postgresUsageSnapshots(ask);
    expect(await snapshots.read(mine)).toBeNull();
    expect(await snapshots.refresh(mine, groups, 'h')).toMatchObject({ groups_hash: 'h' });
    expect(await postgresCardQuality(ask).read(mine, { decks: [], limit: 5 })).toBeTypeOf('object');
    const other = await token({ sub: SESSION, email: 'x@ug.uchile.cl' });
    await expect(stats.atlas(other)).rejects.toThrow();
  });
});

const ERROR = {
  kind: 'unhandled' as const,
  page: '/',
  message: 'x is not a function',
  version: 'v1',
  viewport: '375x812',
  stack: 'at a.js:1',
  os: 'iOS',
  browser: 'Safari',
  phone: true,
};

describe('what the API keeps in the users’ database', () => {
  beforeEach(() =>
    db.exec('truncate panel.usage_events, panel.client_errors, panel.material_access'),
  );

  it('counts the opens and groups the errors', async () => {
    const log = postgresEventLog(users);
    await log.flush();
    log.usage.record({ kind: 'note', path: '/api/notes/a' });
    log.usage.record({ kind: 'note', path: '/api/notes/a' });
    log.usage.record({ kind: 'search', path: '/api/search', context: 'note' });
    log.errors.record({ ...ERROR, account: OWNER });
    log.errors.record({ ...ERROR, os: '', account: null });
    log.access.record({ userId: OWNER, kind: 'note' });
    log.access.record({ userId: OWNER, kind: 'plate' });
    await log.flush();
    const audit = await postgresAccessAuditReader(users).read();
    expect(audit.flagged).toEqual([]);
    expect(audit.top).toEqual([
      expect.objectContaining({ userId: OWNER, today: 2, last7d: 2, notes: 1, plates: 1 }),
    ]);
    await db.exec(
      `insert into public.content_reports (target_kind, target_id, location, category, comment)
       values ('note', 'AP-1', '{"path":"/semesters/1/courses/c/notes/tema-1"}'::jsonb, 'text', 'typo')`,
    );
    const resolver = postgresReportResolver(users);
    expect(await resolver.resolvePublished(['note:tema-1'])).toBe(1);
    expect(await resolver.resolvePublished([])).toBe(0);
    const opens = await postgresOpensReader(users).read();
    expect(opens.items).toEqual([{ kind: 'note', path: '/api/notes/a', count: 2 }]);
    expect(opens.searches).toEqual([{ context: 'note', count: 1 }]);
    expect(opens.hourly.map((h) => h.count).sort()).toEqual([1, 2]);
    expect(opens.hourly[0]!.hour).toMatch(/^\d{4}-\d\d-\d\dT\d\d:00:00Z$/);
    const groups = await postgresErrorsReader(users).read(7);
    expect(groups).toHaveLength(1);
    expect(groups[0]).toMatchObject({ count: 2, anonymous: 1, people: 1, accounts: [OWNER] });
    expect(groups[0]).toMatchObject({
      os: '',
      systems: ['iOS'],
      browsers: ['Safari'],
      phone: true,
    });
  });

  it('keeps for the next time what could not be written, up to a limit', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const call = vi.fn((..._: unknown[]) => Promise.reject<string>(new Error('down')));
    const log = postgresEventLog({ call, read: vi.fn() });
    for (let i = 0; i < 5001; i++) log.usage.record({ kind: 'note', path: String(i) });
    await log.flush();
    log.usage.record({ kind: 'note', path: 'later' });
    call.mockImplementation(() => Promise.resolve('null'));
    await log.flush();
    await log.flush();
    expect(call).toHaveBeenCalledTimes(2);
    const { p } = call.mock.calls[1]![3] as { p: { usage: { path: string }[] } };
    expect([p.usage.length, p.usage[0]!.path]).toEqual([5000, '0']);
  });

  it('writes a report with characters the database does not take, and lets go of one it refuses', async () => {
    const log = postgresEventLog(users);
    const odd = { ...ERROR, message: 'nul \u0000 half \ud83d', page: '/odd' };
    log.errors.record({ ...odd, account: null });
    await log.flush();
    const group = (await postgresErrorsReader(users).read(7)).find((g) => g.page === '/odd');
    expect(group?.message).toBe('nul  half \uFFFD');
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const refusal = Object.assign(new Error('no'), { code: '22P02' });
    const call = vi.fn(() => Promise.reject(refusal));
    const refused = postgresEventLog({ call, read: vi.fn() });
    refused.errors.record({ ...odd, account: null });
    await refused.flush();
    await refused.flush();
    expect(call).toHaveBeenCalledTimes(1);
    const shapeless = { call: () => Promise.resolve('[{}]'), read: vi.fn() };
    expect(await postgresErrorsReader(shapeless).read(7)).toEqual([]);
  });

  it('lets no student reach it', async () => {
    const mine = await owner();
    const as = (fn: string, args: object) =>
      users.call({ role: 'authenticated', claims: { sub: OWNER, mine } }, 'panel', fn, args);
    await expect(as('run_task', { task: 'purge_old_undo' })).rejects.toThrow('permission denied');
    await expect(as('usage_opens', {})).rejects.toThrow('permission denied');
  });
});

describe('what the panel charts', () => {
  it('counts what happened each day, with zeros where nothing did', async () => {
    await db.query(
      'insert into public.profiles (id, email) values ($1, $2) on conflict (id) do nothing',
      [OWNER, OWNER_EMAIL],
    );
    await db.exec(`update public.profiles set created_at = now();
      truncate panel.usage_events; insert into panel.usage_events (at, kind, path, context)
        values (now(), 'note', '/api/notes/a', ''), (now() - interval '3 days', 'search', '/api/search', 'note')`);
    const days = await postgresDailyFigures(users).read();
    expect(days).toHaveLength(365);
    expect(days.at(-1)).toMatchObject({ accounts: 1, notes: 1, searches: 0, cards: 0 });
    expect(days.at(-4)).toMatchObject({ accounts: 0, notes: 0, searches: 1 });
  });

  it('adds up the answers of every process, once a minute or when it ends', async () => {
    let now = Date.UTC(2026, 11, 27, 18, 3);
    const one = postgresTraffic(users, () => now);
    const other = postgresTraffic(users, () => now);
    await one.flush(true);
    one.meter.record({ area: 'material', status: 200, ms: 20 });
    one.meter.record({ area: 'material', status: 503, ms: 20_000 });
    other.meter.record({ area: 'material', status: 200, ms: 5 });
    await one.flush();
    const read = () => postgresTrafficReader(users).read(Date.UTC(2026, 11, 27, 17), 1800);
    expect(await read()).toEqual([]);
    await other.flush(true);
    now += 60_000;
    await one.flush();
    expect(await read()).toEqual([
      {
        step: 2,
        area: 'material',
        requests: 3,
        errors: 1,
        took: [1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1],
      },
    ]);
  });

  it('loses the traffic it cannot write, without failing', async () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const call = vi.fn(() => Promise.reject(new Error('down')));
    const traffic = postgresTraffic({ call, read: vi.fn() });
    traffic.meter.record({ area: 'panel', status: 200, ms: 1 });
    await traffic.flush(true);
    await traffic.flush(true);
    expect([call, logged].map((f) => f.mock.calls.length)).toEqual([1, 1]);
  });
});

describe('the scheduled tasks', () => {
  const event = (job: string) => ({ Records: [{ messageId: 'm', body: JSON.stringify({ job }) }] });

  it.each([
    'purge_deleted_accounts',
    'anonymize_old_reports',
    'refresh_card_quality',
    'purge_old_undo',
    'purge_old_events',
    'usage',
    'release',
  ])('%s runs and says so', async (job) => {
    const said = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    await jobsHandler({ users, content })(event(job));
    expect(JSON.parse(said.mock.calls[0]![0] as string)).toMatchObject({ job, message: 'm' });
  });

  it('leaves the opens ready for the panel', async () => {
    vi.spyOn(console, 'log').mockImplementation(() => undefined);
    await jobsHandler({ users, content })(event('usage'));
    expect(await postgresUsageStore(users).get()).toMatchObject({
      opens: { status: 'ok' },
      daily: expect.any(Array) as unknown,
    });
  });

  it('leaves the comparison of the draft ready for «Publicaciones»', async () => {
    vi.spyOn(console, 'log').mockImplementation(() => undefined);
    await jobsHandler({ users, content })(event('release'));
    const { rows } = await contentDb.query('select reading from release_readings order by 1');
    expect(rows).toEqual([{ reading: 'inputs' }, { reading: 'plates' }, { reading: 'summary' }]);
  });

  it('fails, so that the queue tries again, when there is no such task or the opens cannot be read', async () => {
    await expect(jobsHandler({ users, content })(event('drop_everything'))).rejects.toThrow(
      'no such task',
    );
    await expect(
      users.call({ role: 'service_role' }, 'panel', 'run_task', { task: 'other' }),
    ).rejects.toThrow('unknown_task');
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const half: Database = {
      read: (...args) => users.read(...args),
      call: (caller, schema, name, args) =>
        name === 'usage_opens'
          ? Promise.reject(new Error('down'))
          : users.call(caller, schema, name, args),
    };
    await expect(jobsHandler({ users: half, content })(event('usage'))).rejects.toThrow(
      'the opens could not be read',
    );
  });
});
