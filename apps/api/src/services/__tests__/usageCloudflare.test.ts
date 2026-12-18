// Tests for the Cloudflare part of «Uso»: computed from its sources, kept while recent, recomputed when old, missing or asked.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MockInstance } from 'vitest';
import type { UsageCloudflareFigures } from '@qv/schema/http';
import type { UsageCloudflareStore } from '../../ports/usage';
import { cloudflareUsage, computeCloudflareUsage } from '../usageCloudflare';

const NOW = Date.UTC(2026, 11, 16, 12, 0, 0);
const COUNTS = { hourly: [], items: [], searches: [] };
const sources = (over: Partial<Parameters<typeof computeCloudflareUsage>[0]> = {}) => ({
  usageOpens: { read: async () => COUNTS },
  workerRequests: { read: async () => [{ day: '2026-12-15', requests: 7 }] },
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
  it('the opens and the Worker requests, stamped with the moment', async () => {
    expect(await computeCloudflareUsage(sources())).toEqual({
      computedAt: '2026-12-16T12:00:00.000Z',
      opens: { status: 'ok', counts: COUNTS },
      workerRequests: [{ day: '2026-12-15', requests: 7 }],
    });
  });

  it('a source that is not configured is not_configured and null, without an error', async () => {
    const figures = await computeCloudflareUsage(
      sources({ usageOpens: null, workerRequests: null }),
    );
    expect(figures.opens).toEqual({ status: 'not_configured' });
    expect(figures.workerRequests).toBeNull();
    expect(error).not.toHaveBeenCalled();
  });

  it('a source that fails is unavailable and null, and the failure is logged', async () => {
    const figures = await computeCloudflareUsage(
      sources({
        usageOpens: { read: () => Promise.reject(new Error('sin red')) },
        workerRequests: { read: () => Promise.reject(new Error('403')) },
      }),
    );
    expect(figures.opens).toEqual({ status: 'unavailable' });
    expect(figures.workerRequests).toBeNull();
    expect(error).toHaveBeenCalledTimes(2);
  });
});

describe('cloudflareUsage', () => {
  const memoryStore = (kept: unknown = null) => {
    const store = {
      kept,
      puts: 0,
      get: async () => store.kept,
      put: async (f: UsageCloudflareFigures) => {
        store.puts++;
        store.kept = f;
      },
    };
    return store;
  };

  it('figures kept less than 20 minutes ago are returned as they are', async () => {
    const kept: UsageCloudflareFigures = {
      computedAt: new Date(NOW - 19 * 60_000).toISOString(),
      opens: { status: 'unavailable' },
      workerRequests: null,
    };
    const store = memoryStore(kept);
    expect(await cloudflareUsage(store, sources(), false)).toEqual(kept);
    expect(store.puts).toBe(0);
  });

  it('old figures, or a request for fresh ones, are computed again and kept', async () => {
    const old: UsageCloudflareFigures = {
      computedAt: new Date(NOW - 21 * 60_000).toISOString(),
      opens: { status: 'unavailable' },
      workerRequests: null,
    };
    const store = memoryStore(old);
    const again = await cloudflareUsage(store, sources(), false);
    expect(again.opens.status).toBe('ok');
    expect(store.kept).toEqual(again);
    const recent = memoryStore({ ...again });
    await cloudflareUsage(recent, sources(), true);
    expect(recent.puts).toBe(1);
  });

  it('a store that cannot be read or written does not stop the figures: it is logged', async () => {
    const store: UsageCloudflareStore = {
      get: () => Promise.reject(new Error('r2 caído')),
      put: () => Promise.reject(new Error('r2 lleno')),
    };
    const figures = await cloudflareUsage(store, sources(), false);
    expect(figures.opens.status).toBe('ok');
    expect(error).toHaveBeenCalledTimes(1);
  });

  it('kept figures that do not fit the shape are not trusted', async () => {
    const store = memoryStore({ computedAt: new Date(NOW).toISOString(), opens: 'ok' });
    const figures = await cloudflareUsage(store, sources(), false);
    expect(figures.opens.status).toBe('ok');
    expect(store.puts).toBe(1);
  });
});
