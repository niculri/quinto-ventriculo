// Tests for GET /api/admin/usage: the figures only an administrator reads.
import { describe, expect, it, vi } from 'vitest';
import { UsageReport } from '@qv/schema';
import { memoryUsageEvents } from '../../../adapters/memory/usageEvents';
import type { UsageSnapshots } from '../../../ports/usage';
import { ADMIN, STUDENT, appWith, get, open, post, row } from '../../../test/usageApp';

/** A users' database that keeps the snapshot it was last asked to compute. */
function keptSnapshots() {
  const s = {
    refreshed: 0,
    kept: null as {
      computed_at: string;
      groups_hash: string;
      usage: unknown;
      atlas: null;
      activity: null;
    } | null,
    read: async () => s.kept,
    refresh: async (_token: string, _groups: unknown, hash: string) => {
      s.refreshed++;
      s.kept = {
        computed_at: new Date().toISOString(),
        groups_hash: hash,
        usage: row(),
        atlas: null,
        activity: null,
      };
      return s.kept;
    },
  };
  return s satisfies UsageSnapshots;
}

/** A visit where the work after answering goes on by itself, as in the Worker and on the machine: into `behind`. */
const visitBehind = (app: ReturnType<typeof appWith>['app'], behind: Promise<unknown>[]) => {
  const headers = { Authorization: `Bearer ${ADMIN}` };
  return app.fetch(
    new Request('https://sitio.test/api/admin/usage', { headers }),
    {},
    {
      waitUntil: (work: Promise<unknown>) => {
        behind.push(work);
      },
      passThroughOnException: () => undefined,
      props: {},
    },
  );
};

describe('GET /api/admin/usage', () => {
  it('the Worker requests are null when their reader fails, and the rest of the report still comes', async () => {
    const failing = appWith({
      workerRequests: {
        read: async () => {
          throw new Error('Analytics caído');
        },
      },
    }).app;
    const r = await get(failing, '/api/admin/usage', ADMIN);
    expect(r.status).toBe(200);
    expect(UsageReport.parse(await r.json()).workerRequests).toBeNull();
  });

  it('a student and an anonymous visitor get «no existe», never a figure', async () => {
    const { app, asked } = appWith();
    const r = await get(app, '/api/admin/usage', STUDENT);
    expect(r.status).toBe(404);
    expect(r.headers.get('Cache-Control')).toBe('no-store');
    expect((await get(app, '/api/admin/usage', null)).status).toBe(401);
    expect(asked).toEqual([]);
  });

  it('without the secret: the database figures and «not configured»', async () => {
    const { app, asked } = appWith();
    const r = await get(app, '/api/admin/usage', ADMIN);
    expect(r.status).toBe(200);
    expect(r.headers.get('Cache-Control')).toBe('no-store');
    const body = UsageReport.parse(await r.json());
    expect(body.opensStatus).toBe('not_configured');
    expect(body.opens).toBeNull();
    expect(body.totals.today.activeStudents).toBe(6);
    expect(body.invited).toEqual({ signedIn: 7, never: 2 });
    expect(body.decks).toEqual([{ deckId: '5', students: 6, answers: 120, newCards: 4 }]);
    expect(asked).toHaveLength(1);
    expect(asked[0]!.token).toBe(ADMIN);
    expect(asked[0]!.groups).toEqual({
      decks: {
        '3': [null, null, 'ramo'],
        '4': [null, 'ramo/certamen-1', 'ramo'],
        '5': ['5', 'ramo/certamen-1', 'ramo'],
        '6': ['5', 'ramo/certamen-1', 'ramo'],
      },
      quizzes: { 'test-de-prueba': ['ramo/certamen-1', 'ramo'] },
    });
  });

  it('reads what the users’ database keeps, and computes it before answering only the first time', async () => {
    const snapshots = keptSnapshots();
    const { app } = appWith({ usageSnapshots: snapshots });
    expect((await get(app, '/api/admin/usage', ADMIN)).status).toBe(200);
    expect((await get(app, '/api/admin/usage', ADMIN)).status).toBe(200);
    expect(snapshots.refreshed).toBe(1);
  });

  it('after a change of the catalog it answers with what it has and computes again behind, once a minute', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const snapshots = keptSnapshots();
    let t = 1_800_000_000;
    const { app } = appWith({ usageSnapshots: snapshots, now: () => t });
    await get(app, '/api/admin/usage', ADMIN);
    snapshots.kept!.groups_hash = 'de otro catálogo';
    const { refresh } = snapshots;
    let finish: () => void = () => undefined;
    let asked = 0;
    snapshots.refresh = async (...args) => {
      asked++;
      await new Promise<void>((resolve) => {
        finish = resolve;
      });
      if (asked === 1) throw new Error('ocupada');
      return refresh(...args);
    };
    const behind: Promise<unknown>[] = [];
    const visit = () => visitBehind(app, behind);
    // The figures come while the others are still being computed, and a second visit does not ask for them too.
    expect((await visit()).status).toBe(200);
    expect((await visit()).status).toBe(200);
    expect([asked, behind.length]).toEqual([1, 1]);
    finish();
    await behind[0];
    expect(snapshots.kept!.groups_hash).toBe('de otro catálogo');
    // It failed: a minute later the next visit tries again.
    t += 60;
    expect((await visit()).status).toBe(200);
    finish();
    await behind[1];
    expect(snapshots.kept!.groups_hash).not.toBe('de otro catálogo');
  });

  it('«Recalcular» computes it now, also with a snapshot that is up to date, only for an administrator', async () => {
    const snapshots = keptSnapshots();
    const { app } = appWith({ usageSnapshots: snapshots });
    await get(app, '/api/admin/usage', ADMIN);
    const r = await post(app, '/api/admin/usage/refresh', ADMIN);
    expect(r.status).toBe(200);
    expect(UsageReport.parse(await r.json()).totals.today.activeStudents).toBe(6);
    expect(snapshots.refreshed).toBe(2);
    expect((await post(app, '/api/admin/usage/refresh', STUDENT)).status).toBe(404);
    expect(snapshots.refreshed).toBe(2);
  });

  it('the Cloudflare part: what the cron kept, and read again after answering when it is old', async () => {
    let t = 1_800_000_000;
    let reads = 0;
    let slow = Promise.resolve();
    const store = {
      kept: null as { computedAt: string } | null,
      get: async () => store.kept,
      put: async (f: { computedAt: string }) => {
        store.kept = f;
      },
    };
    const { app } = appWith({
      now: () => t,
      usageCloudflare: store,
      usageOpens: {
        read: async () => {
          reads++;
          await slow;
          return { hourly: [], items: [], searches: [] };
        },
      },
    });
    const behind: Promise<unknown>[] = [];
    await visitBehind(app, behind);
    await visitBehind(app, behind);
    expect([reads, behind.length]).toEqual([1, 0]);
    const first = store.kept!.computedAt;
    t += 21 * 60;
    let finish: () => void = () => undefined;
    slow = new Promise((resolve) => {
      finish = resolve;
    });
    const r = await visitBehind(app, behind);
    expect(UsageReport.parse(await r.json()).opensStatus).toBe('ok');
    expect([reads, store.kept!.computedAt]).toEqual([2, first]);
    finish();
    await behind[0];
    expect(store.kept!.computedAt > first).toBe(true);
  });

  it('the opens that cannot be read: the database figures and «unavailable»', async () => {
    const { app } = appWith({
      usageOpens: {
        read: async () => {
          throw new Error('sin red');
        },
      },
    });
    const body = UsageReport.parse(await (await get(app, '/api/admin/usage', ADMIN)).json());
    expect(body.opensStatus).toBe('unavailable');
    expect(body.opens).toBeNull();
    expect(body.totals.last30.activeStudents).toBe(9);
  });

  it('a database that refuses: 503, and nothing kept', async () => {
    let fail = true;
    const { app } = appWith({
      usageStats: {
        stats: async () => {
          if (fail) throw new Error('admin_usage: 403');
          return row();
        },
        atlas: async () => ({}),
        activity: async () => ({}),
      },
    });
    expect((await get(app, '/api/admin/usage', ADMIN)).status).toBe(503);
    fail = false;
    expect((await get(app, '/api/admin/usage', ADMIN)).status).toBe(200);
  });

  it('the atlas by student, exact; without it (or out of shape), the rest of the report and «atlas: null»', async () => {
    const body = UsageReport.parse(
      await (await get(appWith().app, '/api/admin/usage', ADMIN)).json(),
    );
    expect(body.atlas).toEqual({
      last7: { searches: 4, platesOpened: 6, students: 2 },
      last30: { searches: 9, platesOpened: 15, students: 3 },
    });
    for (const atlas of [
      async () => {
        throw new Error('admin_atlas_usage: 404');
      },
      async () => ({ last_7: { searches: -1 } }),
    ]) {
      const { app } = appWith({
        usageStats: { stats: async () => row(), atlas, activity: async () => ({}) },
      });
      const other = UsageReport.parse(await (await get(app, '/api/admin/usage', ADMIN)).json());
      expect(other.atlas).toBeNull();
      expect(other.totals.last30.activeStudents).toBe(9);
    }
  });

  it('the students’ activity of 90 days; without it (or out of shape), the rest of the report and «activity: null»', async () => {
    const body = UsageReport.parse(
      await (await get(appWith().app, '/api/admin/usage', ADMIN)).json(),
    );
    expect(body.activity?.days).toHaveLength(90);
    expect(body.activity?.days.at(-1)?.day).toBe(body.today);
    for (const activity of [
      async () => {
        throw new Error('admin_activity_report: 404');
      },
      async () => ({ days: [] }),
    ]) {
      const { app } = appWith({
        usageStats: { stats: async () => row(), atlas: async () => ({}), activity },
      });
      const other = UsageReport.parse(await (await get(app, '/api/admin/usage', ADMIN)).json());
      expect(other.activity).toBeNull();
      expect(other.totals.last30.activeStudents).toBe(9);
    }
  });

  it('with the opens: by the site’s day, all exact', async () => {
    const events = memoryUsageEvents();
    const { app } = appWith({ usageEvents: events, usageOpens: events });
    for (let i = 0; i < 6; i++) await open(app, { kind: 'note', id: 'apunte' });
    for (let i = 0; i < 3; i++) await open(app, { kind: 'deck', id: '5' });
    events.points.push({
      kind: 'quiz',
      path: '/api/quizzes/test-de-prueba',
      at: Date.now() - 2 * 86_400_000,
    });
    const body = UsageReport.parse(await (await get(app, '/api/admin/usage', ADMIN)).json());
    expect(body.opensStatus).toBe('ok');
    expect(body.opens!.totals.today).toEqual({ notes: 6, decks: 3, quizzes: 0, searches: 0 });
    expect(body.opens!.days.at(-1)).toEqual({
      day: body.today,
      notes: 6,
      decks: 3,
      quizzes: 0,
      searches: 0,
    });
    expect(body.opens!.days.at(-3)).toEqual({
      day: body.days.at(-3)!.day,
      notes: 0,
      decks: 0,
      quizzes: 1,
      searches: 0,
    });
    expect(body.opens!.top).toEqual([
      { kind: 'note', id: 'apunte', opens: 6 },
      { kind: 'deck', id: '5', opens: 3 },
      { kind: 'quiz', id: 'test-de-prueba', opens: 1 },
    ]);
  });
});
