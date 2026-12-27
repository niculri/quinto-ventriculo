// «Servidores»: the steps of each period, the times of the answers and what is kept for a minute.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { demoServers, demoTraffic } from '../../adapters/memory/servers';
import { TRAFFIC_BOUNDS } from '../../ports/traffic';
import type { StepTraffic, TrafficReader } from '../../ports/traffic';
import { serversReader, stepsOf, timeOf } from '../servers';

const NOW = Date.UTC(2026, 11, 27, 18, 40);
const iso = (ms: number) => new Date(ms).toISOString();
const took = (counts: Record<number, number>) =>
  [...TRAFFIC_BOUNDS, null].map((_, i) => counts[i] ?? 0);

afterEach(() => {
  vi.restoreAllMocks();
});

describe('stepsOf', () => {
  it('a day by half hours and a week by three hours, up to the one of now', () => {
    const day = stepsOf('day', NOW);
    expect([iso(day.from), day.count]).toEqual(['2026-12-26T19:00:00.000Z', 48]);
    const week = stepsOf('week', NOW);
    expect(iso(week.from + 55 * week.seconds * 1000)).toBe('2026-12-27T18:00:00.000Z');
  });

  it('a month by site days, which start at 4:00 in Santiago in summer and in winter', () => {
    expect(iso(stepsOf('month', NOW).from)).toBe('2026-11-28T07:00:00.000Z');
    expect(iso(stepsOf('month', Date.UTC(2026, 6, 15, 18)).from)).toBe('2026-06-16T08:00:00.000Z');
  });
});

describe('timeOf', () => {
  it('falls between the bounds of the answers it is about', () => {
    expect(timeOf(took({}), 0.5)).toBeNull();
    expect(timeOf(took({ 0: 10 }), 0.5)).toBe(5);
    expect(timeOf(took({ 1: 90, 4: 10 }), 0.5)).toBe(18);
    expect(timeOf(took({ 1: 90, 4: 10 }), 0.95)).toBe(88);
    expect(timeOf(took({ 14: 1 }), 0.95)).toBe(10_000);
  });
});

describe('serversReader', () => {
  const TRAFFIC: StepTraffic[] = [
    { step: 0, area: 'material', requests: 3, errors: 1, took: took({ 1: 3 }) },
    { step: 0, area: 'student', requests: 1, errors: 0, took: took({ 1: 1 }) },
    { step: 47, area: 'panel', requests: 5, errors: 2, took: took({ 12: 5 }) },
  ];

  it('adds up what the students ask for, and the panel apart', async () => {
    const report = await serversReader({
      now: () => NOW / 1000,
      serverMetrics: demoServers(),
      trafficReader: { read: async () => TRAFFIC },
      version: 'v1',
    }).read('day');
    expect(report).toMatchObject({ range: 'day', version: 'v1', generatedAt: iso(NOW) });
    expect(report.steps).toHaveLength(48);
    expect(report.api!.total).toMatchObject({ requests: 4, errors: 1 });
    expect(report.api!.steps[0]!.requests).toBe(4);
    expect(report.api!.steps[47]).toEqual({ requests: 0, errors: 0, median: null, p95: null });
    expect(report.api!.areas.map((a) => a.requests)).toEqual([3, 1, 5]);
    expect(report.machine!.cpu).toHaveLength(48);
  });

  it('keeps each period for a minute, and goes on without the traffic when it cannot be read', async () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    let now = NOW / 1000;
    const read = vi.fn<TrafficReader['read']>((from, seconds) => demoTraffic().read(from, seconds));
    const reader = serversReader({
      now: () => now,
      serverMetrics: demoServers(),
      trafficReader: { read },
      version: null,
    });
    const first = await reader.read('week');
    expect(await reader.read('week')).toBe(first);
    await reader.read('month');
    expect(read).toHaveBeenCalledTimes(2);
    now += 60;
    read.mockRejectedValue(new Error('down'));
    expect((await reader.read('week')).api).toBeNull();
    expect(logged).toHaveBeenCalledOnce();
  });
});
