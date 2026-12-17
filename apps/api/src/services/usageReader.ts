// The «Uso» report as the panel reads it: the figures the users' database keeps (computed every 10 minutes) with the
// Cloudflare part the cron keeps; computed now when there are none yet, the catalog changed or «Recalcular» asks it.
import type { UsageReport } from '@qv/schema';
import { AdminUsageSnapshotRow } from '@qv/schema/http';
import type { Dependencies } from '../dependencies';
import type { UsageGroups } from '../ports/usage';
import { activityUsage } from './usageActivity';
import { cloudflareUsage } from './usageCloudflare';
import { atlasUsage, usageGroups, usageReport } from './usageReport';

type UsageReading = { ok: true; report: UsageReport } | { ok: false };

export interface UsageReader {
  read(token: string, options?: { fresh?: boolean }): Promise<UsageReading>;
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

export function usageReader(deps: Dependencies): UsageReader {
  const snapshot = async (token: string, fresh: boolean) => {
    const groups = usageGroups(await deps.repository.catalog());
    const hash = await groupsHash(groups);
    if (!fresh) {
      const kept = AdminUsageSnapshotRow.nullable().parse(await deps.usageSnapshots.read(token));
      if (kept?.groups_hash === hash) return kept;
    }
    return AdminUsageSnapshotRow.parse(await deps.usageSnapshots.refresh(token, groups, hash));
  };

  return {
    async read(token, options = {}) {
      const fresh = options.fresh ?? false;
      const [kept, cloudflare] = await Promise.all([
        snapshot(token, fresh).then(
          (s) => ({ ok: true as const, s }),
          (e: unknown) => ({ ok: false as const, e }),
        ),
        cloudflareUsage(
          deps.usageCloudflare,
          {
            usageOpens: deps.configured.usageOpens ? deps.usageOpens : null,
            workerRequests: deps.configured.workerRequests ? deps.workerRequests : null,
            now: () => deps.now() * 1000,
          },
          fresh,
        ),
      ]);
      if (!kept.ok) {
        console.error(kept.e);
        return { ok: false };
      }
      const report = usageReport(kept.s.usage, cloudflare.opens, {
        workerRequests: cloudflare.workerRequests,
        atlas: partOrNull(kept.s.atlas, atlasUsage),
        activity: partOrNull(kept.s.activity, activityUsage),
      });
      return { ok: true, report };
    },
  };
}
