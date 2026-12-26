// Tests the usage recorder with a made-up browser: batches every 30 s or of 50, everything at once with `keepalive`
// when the page hides (after the spans' parts), nothing while off, and a failure that changes nothing.
import { nextTurn } from '@qv/test-setup/wait';
import { describe, expect, it, vi } from 'vitest';
import type { ActivityEvent } from '@qv/schema/user';
import { ActivityRecorder } from '../ActivityRecorder';
import type { ActivityEnvironment, PageWatcher } from '../ActivityRecorder';
import type { ActivityRepository } from '../repository';

function setUp(record: ActivityRepository['record'] = async (events) => events.length) {
  const sent: { events: ActivityEvent[]; keepalive: boolean }[] = [];
  let page: PageWatcher | null = null;
  let tick: (() => void) | null = null;
  const stops = { page: 0, timer: 0 };
  const env: ActivityEnvironment & { t: number } = {
    t: Date.parse('2026-12-12T15:00:00Z'),
    now: () => env.t,
    device: () => 'phone',
    visible: () => true,
    watchPage: (w) => {
      page = w;
      return () => {
        stops.page += 1;
        page = null;
      };
    },
    every: (ms, run) => {
      expect(ms).toBe(30_000);
      tick = run;
      return () => {
        stops.timer += 1;
        tick = null;
      };
    },
  };
  const repository: ActivityRepository = {
    record: async (events, options) => {
      sent.push({ events, keepalive: options.keepalive });
      return record(events, options);
    },
  };
  const recorder = new ActivityRecorder(repository, env);
  return {
    recorder,
    env,
    sent,
    stops,
    hide: () => page?.hidden(),
    show: () => page?.shown(),
    tick: () => tick?.(),
  };
}

const view = (path = '/') => ({ kind: 'page_view' as const, path });
const settle = nextTurn;

describe('ActivityRecorder', () => {
  it('keeps nothing while off, and only while on', async () => {
    const r = setUp();
    r.recorder.push(view());
    r.recorder.set(true);
    r.recorder.set(true);
    expect(r.recorder.on).toBe(true);
    r.recorder.push(view('/a'));
    r.tick();
    await settle();
    expect(r.sent.map((s) => s.events.map((e) => (e.kind === 'page_view' ? e.path : '')))).toEqual([
      ['/a'],
    ]);
  });

  it('each event with its moment and device; one that does not fit is dropped', async () => {
    const r = setUp();
    r.recorder.set(true);
    r.recorder.push(view('/plates'));
    r.recorder.push(view('no-slash'));
    r.tick();
    await settle();
    expect(r.sent[0]!.events).toEqual([
      { kind: 'page_view', path: '/plates', at: '2026-12-12T15:00:00.000Z', device: 'phone' },
    ]);
    expect(r.sent[0]!.keepalive).toBe(false);
  });

  it('every 30 s sends what waits, and nothing when nothing waits', async () => {
    const r = setUp();
    r.recorder.set(true);
    r.tick();
    await settle();
    expect(r.sent).toEqual([]);
  });

  it('50 waiting go at once, without waiting for the 30 s', async () => {
    const r = setUp();
    r.recorder.set(true);
    for (let i = 0; i < 49; i++) r.recorder.push(view(`/${String(i)}`));
    expect(r.sent).toEqual([]);
    r.recorder.push(view('/49'));
    await settle();
    expect(r.sent.map((s) => s.events.length)).toEqual([50]);
  });

  it('on hiding, the spans add their part first and every batch goes with keepalive', async () => {
    const r = setUp(async () => {
      throw new Error('offline');
    });
    r.recorder.set(true);
    const order: string[] = [];
    const stop = r.recorder.watch({
      hidden: () => {
        order.push('hidden');
        r.recorder.push(view('/part'));
      },
      shown: () => order.push('shown'),
    });
    for (let i = 0; i < 70; i++) r.recorder.push(view(`/${String(i)}`));
    await settle();
    r.hide();
    r.show();
    await settle();
    expect(order).toEqual(['hidden', 'shown']);
    expect(r.sent.map((s) => [s.events.length, s.keepalive])).toEqual([
      [50, false],
      [21, true],
    ]);
    expect(r.sent[1]!.events.at(-1)).toMatchObject({ path: '/part' });
    stop();
    r.hide();
    expect(order).toEqual(['hidden', 'shown']);
  });

  it('turned off, it stops listening and sends what was waiting', async () => {
    const r = setUp();
    r.recorder.set(false);
    r.recorder.set(true);
    r.recorder.push(view('/a'));
    r.recorder.set(false);
    await settle();
    expect(r.stops).toEqual({ page: 1, timer: 1 });
    expect(r.sent).toHaveLength(1);
    r.recorder.push(view('/b'));
    await r.recorder.flush(false);
    expect(r.sent).toHaveLength(1);
  });

  it('past 500 waiting, the oldest are dropped', async () => {
    const r = setUp();
    const record = vi.fn<ActivityRepository['record']>(async () => 0);
    const recorder = new ActivityRecorder({ record }, { ...r.env, now: () => r.env.t });
    recorder.set(true);
    const spy = vi.spyOn(recorder, 'flush').mockResolvedValue();
    for (let i = 0; i < 520; i++) recorder.push(view(`/${String(i)}`));
    spy.mockRestore();
    await recorder.flush(false);
    const paths = record.mock.calls.flatMap(([events]) =>
      events.map((e) => (e.kind === 'page_view' ? e.path : '')),
    );
    expect(paths).toHaveLength(500);
    expect(paths[0]).toBe('/20');
  });

  it('gives the clock and whether the page is visible', () => {
    const r = setUp();
    expect(r.recorder.now()).toBe(r.env.t);
    expect(r.recorder.visible()).toBe(true);
  });
});
