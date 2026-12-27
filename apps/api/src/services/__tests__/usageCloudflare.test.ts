// Tests for the opens and the days of «Uso»: computed from its sources, kept, and said to be old after 20 minutes.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MockInstance } from 'vitest';
import type { UsageCloudflareFigures } from '@qv/schema/http';
import { demoDailyFigures } from '../../adapters/memory/usage';
import type { UsageCloudflareStore } from '../../ports/usage';
import {
  computeCloudflareUsage,
  keptCloudflareUsage,
  refreshCloudflareUsage,
} from '../usageCloudflare';

const NOW = Date.UTC(2026, 11, 16, 12, 0, 0);
const COUNTS = { hourly: [], items: [], searches: [] };
const sources = (over: Partial<Parameters<typeof computeCloudflareUsage>[0]> = {}) => ({
  usageOpens: { read: async () => COUNTS },
  dailyFigures: demoDailyFigures(() => NOW),
  now: () => NOW,
  ...over,
});

let error: MockInstance<typeof console.error>;
beforeEach(() => {
  error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
});
afterEach(() => {
  error.mockRestore();
});

describe('computeCloudflareUsage', () => {
  it('the opens and the figures by day, stamped with the moment', async () => {
    expect(await computeCloudflareUsage(sources())).toEqual({
      computedAt: '2026-12-16T12:00:00.000Z',
      opens: { status: 'ok', counts: COUNTS },
      daily: await demoDailyFigures(() => NOW).read(),
    });
  });

  it('a source that is not configured is not_configured and null, without an error', async () => {
    const figures = await computeCloudflareUsage(sources({ usageOpens: null, dailyFigures: null }));
    expect(figures.opens).toEqual({ status: 'not_configured' });
    expect(figures.daily).toBeNull();
    expect(error).not.toHaveBeenCalled();
  });

  it('a source that fails is unavailable and null, and the failure is logged', async () => {
    const figures = await computeCloudflareUsage(
      sources({
        usageOpens: { read: () => Promise.reject(new Error('sin red')) },
        dailyFigures: { read: () => Promise.reject(new Error('403')) },
      }),
    );
    expect(figures.opens).toEqual({ status: 'unavailable' });
    expect(figures.daily).toBeNull();
    expect(error).toHaveBeenCalledTimes(2);
  });
});

describe('the figures kept', () => {
  it('those of before the figures by day still fit', async () => {
    const before = { computedAt: new Date(NOW).toISOString(), opens: { status: 'unavailable' } };
    const kept = await keptCloudflareUsage(memoryStore(before), () => NOW);
    expect(kept?.figures.daily).toBeNull();
  });

  const memoryStore = (kept: unknown = null) => {
    const store = {
      kept,
      get: async () => store.kept,
      put: async (f: UsageCloudflareFigures) => {
        store.kept = f;
      },
    };
    return store;
  };

  const keptAt = (minutesAgo: number): UsageCloudflareFigures => ({
    computedAt: new Date(NOW - minutesAgo * 60_000).toISOString(),
    opens: { status: 'unavailable' },
    daily: null,
  });

  it('figures are given as they are kept, saying whether they are old', async () => {
    const recent = await keptCloudflareUsage(memoryStore(keptAt(19)), () => NOW);
    expect(recent).toEqual({ figures: keptAt(19), stale: false });
    const old = await keptCloudflareUsage(memoryStore(keptAt(21)), () => NOW);
    expect(old).toEqual({ figures: keptAt(21), stale: true });
  });

  it('there is nothing kept without figures, with some that do not fit the shape or when they cannot be read', async () => {
    const odd = { computedAt: new Date(NOW).toISOString(), opens: 'ok' };
    const broken = { ...memoryStore(), get: () => Promise.reject(new Error('r2 caído')) };
    for (const store of [memoryStore(), memoryStore(odd), broken])
      expect(await keptCloudflareUsage(store, () => NOW)).toBeNull();
  });

  it('computed again they are kept, and a store that is full does not stop them: it is logged', async () => {
    const store = memoryStore(keptAt(21));
    const figures = await refreshCloudflareUsage(store, sources());
    expect(figures.opens.status).toBe('ok');
    expect(store.kept).toEqual(figures);
    const full: UsageCloudflareStore = {
      get: async () => null,
      put: () => Promise.reject(new Error('r2 lleno')),
    };
    expect((await refreshCloudflareUsage(full, sources())).opens.status).toBe('ok');
    expect(error).toHaveBeenCalledTimes(1);
  });
});
