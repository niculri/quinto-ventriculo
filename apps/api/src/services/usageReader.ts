// The «Uso» report as the panel reads it: the figures the users' database keeps (computed every 10 minutes) with the opens
// the scheduled job keeps. A visit never waits for them to be computed again: only the first one ever, and «Recalcular».
import type { UsageReport } from '@qv/schema';
import { AdminUsageSnapshotRow } from '@qv/schema/http';
import type { Dependencies } from '../dependencies';
import type { UsageGroups } from '../ports/usage';
import { activityUsage } from './usageActivity';
import type { PublishedCatalog } from './publishedCatalog';
import { keptCloudflareUsage, refreshCloudflareUsage } from './usageCloudflare';
import type { CloudflareUsageSources } from './usageCloudflare';
import { atlasUsage, usageGroups, usageReport } from './usageReport';

type UsageReading =
  /** `refresh` computes again what is old, after answering. */
  { ok: true; report: UsageReport; refresh?: () => Promise<void> } | { ok: false };

/** So that visits one after the other do not each compute them again. */
const REFRESH_EVERY_S = 60;

export interface UsageReader {
  read(token: string, options: { fresh: boolean }): Promise<UsageReading>;
}

interface Groups {
  groups: UsageGroups;
  hash: string;
}

/** The groups' hash: a different one tells the users' database that the catalog changed. */
async function groupsHash(groups: UsageGroups): Promise<string> {
  const bytes = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(JSON.stringify(groups)),
  );
  return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Null when the part is missing or does not fit: the rest of the report does not wait on it. */
function partOrNull<T>(raw: unknown, parse: (raw: unknown) => T): T | null {
  if (raw === null || raw === undefined) return null;
  try {
    return parse(raw);
  } catch (e) {
    console.error(e);
    return null;
  }
}

export function usageReader(deps: Dependencies, catalog: PublishedCatalog): UsageReader {
  const sources: CloudflareUsageSources = {
    usageOpens: deps.configured.usageOpens ? deps.usageOpens : null,
    workerRequests: deps.configured.workerRequests ? deps.workerRequests : null,
    now: () => deps.now() * 1000,
  };
  let refreshedAt = -Infinity;

  const groupsNow = async () => {
    const groups = usageGroups(await catalog());
    return { groups, hash: await groupsHash(groups) };
  };
  const figuresNow = async (token: string, { groups, hash }: Groups) =>
    AdminUsageSnapshotRow.parse(await deps.usageSnapshots.refresh(token, groups, hash));
  const cloudflareNow = () => refreshCloudflareUsage(deps.usageCloudflare, sources);

  /** What is kept, computed now only where there is nothing yet, and what has to be computed again. */
  const read = async (token: string) => {
    const [groups, row, cloudflare] = await Promise.all([
      groupsNow(),
      deps.usageSnapshots.read(token),
      keptCloudflareUsage(deps.usageCloudflare, sources.now),
    ]);
    const kept = AdminUsageSnapshotRow.nullable().parse(row);
    const again: (() => Promise<unknown>)[] = [];
    if (kept && kept.groups_hash !== groups.hash) again.push(() => figuresNow(token, groups));
    if (cloudflare?.stale) again.push(cloudflareNow);
    const [figures, opens] = await Promise.all([
      kept ?? figuresNow(token, groups),
      cloudflare?.figures ?? cloudflareNow(),
    ]);
    return { figures, opens, again };
  };
  const computed = async (token: string) => {
    const [figures, opens] = await Promise.all([
      groupsNow().then((groups) => figuresNow(token, groups)),
      cloudflareNow(),
    ]);
    return { figures, opens, again: [] };
  };

  return {
    async read(token, { fresh }) {
      try {
        const { figures, opens, again } = await (fresh ? computed(token) : read(token));
        const report = usageReport(figures.usage, opens.opens, {
          workerRequests: opens.workerRequests,
          atlas: partOrNull(figures.atlas, atlasUsage),
          activity: partOrNull(figures.activity, activityUsage),
        });
        // One visit at a time computes them again: the others already have what is kept.
        if (!again.length || deps.now() - refreshedAt < REFRESH_EVERY_S)
          return { ok: true, report };
        refreshedAt = deps.now();
        const refresh = async () => {
          for (const r of await Promise.allSettled(again.map((compute) => compute())))
            if (r.status === 'rejected') console.error(r.reason);
        };
        return { ok: true, report, refresh };
      } catch (e) {
        console.error(e);
        return { ok: false };
      }
    },
  };
}
