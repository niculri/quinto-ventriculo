// The Cloudflare part of «Uso» (the opens and the Worker's requests): computed by the Worker's cron and, when it is
// missing or old, by the panel itself.
import { UsageCloudflareFigures } from '@qv/schema/http';
import type { UsageCloudflareStore, UsageOpensReader, WorkerRequestsReader } from '../ports/usage';

export interface CloudflareUsageSources {
  usageOpens: UsageOpensReader | null;
  workerRequests: WorkerRequestsReader | null;
  now: () => number;
}

/** Twice the cron's 10 minutes: past it the cron is not running, and the panel computes them itself. */
const CLOUDFLARE_USAGE_MAX_AGE_MS = 20 * 60_000;

export async function computeCloudflareUsage(
  sources: CloudflareUsageSources,
): Promise<UsageCloudflareFigures> {
  const opens = async (): Promise<UsageCloudflareFigures['opens']> => {
    if (!sources.usageOpens) return { status: 'not_configured' };
    try {
      return { status: 'ok', counts: await sources.usageOpens.read() };
    } catch (e) {
      console.error(e);
      return { status: 'unavailable' };
    }
  };
  const requests = async () => {
    if (!sources.workerRequests) return null;
    try {
      return await sources.workerRequests.read();
    } catch (e) {
      console.error(e);
      return null;
    }
  };
  const [o, workerRequests] = await Promise.all([opens(), requests()]);
  return { computedAt: new Date(sources.now()).toISOString(), opens: o, workerRequests };
}

/** What is kept, if any, and whether it is old: whoever reads it does not wait for the new ones. */
export async function keptCloudflareUsage(
  store: UsageCloudflareStore,
  now: () => number,
): Promise<{ figures: UsageCloudflareFigures; stale: boolean } | null> {
  const kept = UsageCloudflareFigures.safeParse(await store.get().catch(() => null));
  if (!kept.success) return null;
  const age = now() - Date.parse(kept.data.computedAt);
  return { figures: kept.data, stale: age >= CLOUDFLARE_USAGE_MAX_AGE_MS };
}

/** Computed now and kept (a failure to keep them is only logged). */
export async function refreshCloudflareUsage(
  store: UsageCloudflareStore,
  sources: CloudflareUsageSources,
): Promise<UsageCloudflareFigures> {
  const figures = await computeCloudflareUsage(sources);
  await store.put(figures).catch((e: unknown) => {
    console.error(e);
  });
  return figures;
}
