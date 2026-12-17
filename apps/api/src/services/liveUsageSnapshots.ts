// «Uso» computed on each visit, where the users' database keeps no snapshot (the local demo and the tests): the three
// functions' figures in the snapshot's shape; the atlas and the activity are null when their reading fails.
import type { AdminUsageSnapshotRow } from '@qv/schema/http';
import type { UsageSnapshots, UsageStatsSource } from '../ports/usage';

const orNull = async (configured: boolean, read: () => Promise<unknown>) => {
  if (!configured) return null;
  try {
    return await read();
  } catch (e) {
    console.error(e);
    return null;
  }
};

export function liveUsageSnapshots(
  stats: UsageStatsSource,
  configured: boolean,
  now: () => number,
): UsageSnapshots {
  return {
    read: () => Promise.resolve(null),
    async refresh(token, groups, hash) {
      const [usage, atlas, activity] = await Promise.all([
        stats.stats(token, groups),
        orNull(configured, () => stats.atlas(token)),
        orNull(configured, () => stats.activity(token)),
      ]);
      return {
        computed_at: new Date(now()).toISOString(),
        groups_hash: hash,
        usage,
        atlas,
        activity,
      } satisfies AdminUsageSnapshotRow;
    },
  };
}
