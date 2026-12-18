// Tests for the Cloudflare part of «Uso» kept in R2: the object the cron writes, read back as JSON, null when absent.
import { describe, expect, it } from 'vitest';
import { r2UsageCloudflareStore } from '../usageStore';

const FIGURES = {
  computedAt: '2026-12-16T12:00:00.000Z',
  opens: { status: 'not_configured' as const },
  workerRequests: null,
};

function bucket() {
  const objects = new Map<string, { body: string; options: R2PutOptions | undefined }>();
  const r2 = {
    get: async (key: string) => {
      const o = objects.get(key);
      return o ? { json: async () => JSON.parse(o.body) as unknown } : null;
    },
    put: async (key: string, body: string, options?: R2PutOptions) => {
      objects.set(key, { body, options });
    },
  } as unknown as R2Bucket;
  return { r2, objects };
}

describe('r2UsageCloudflareStore', () => {
  it('there is nothing kept until the first put', async () => {
    expect(await r2UsageCloudflareStore(bucket().r2).get()).toBeNull();
  });

  it('what was put is read back, kept as one JSON object under an internal key', async () => {
    const { r2, objects } = bucket();
    const store = r2UsageCloudflareStore(r2);
    await store.put(FIGURES);
    expect(await store.get()).toEqual(FIGURES);
    const [key, kept] = [...objects.entries()][0]!;
    expect(key.startsWith('_internal/')).toBe(true);
    expect(kept.options).toEqual({ httpMetadata: { contentType: 'application/json' } });
  });
});
