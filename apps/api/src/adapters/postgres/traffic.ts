// The API's traffic in the users' database, added up in the memory of each process and written once a minute.
import type { TrafficArea } from '@qv/schema/http';
import { TRAFFIC_BOUNDS } from '../../ports/traffic';
import type { StepTraffic, TrafficMeter, TrafficReader } from '../../ports/traffic';
import { SERVICE } from './call';
import type { Database } from './call';

/** What one row of the table adds up. */
const SLOT_MS = 600_000;
const WRITE_EVERY_MS = 60_000;

interface Sum {
  at: string;
  area: TrafficArea;
  requests: number;
  errors: number;
  took: number[];
}

export function postgresTraffic(db: Database, now = Date.now) {
  let sums = new Map<string, Sum>();
  let writtenAt = now();
  const meter: TrafficMeter = {
    record({ area, status, ms }) {
      const at = new Date(Math.floor(now() / SLOT_MS) * SLOT_MS).toISOString();
      const key = `${at} ${area}`;
      const sum = sums.get(key) ?? {
        at,
        area,
        requests: 0,
        errors: 0,
        took: Array.from({ length: TRAFFIC_BOUNDS.length + 1 }, () => 0),
      };
      sum.requests += 1;
      if (status >= 500) sum.errors += 1;
      const bound = TRAFFIC_BOUNDS.findIndex((b) => ms <= b);
      sum.took[bound < 0 ? TRAFFIC_BOUNDS.length : bound]! += 1;
      sums.set(key, sum);
    },
  };
  return {
    meter,
    /** `all` does not wait for the minute: the process is ending. What cannot be written is lost. */
    async flush(all = false) {
      if (!sums.size || (!all && now() - writtenAt < WRITE_EVERY_MS)) return;
      const group = [...sums.values()];
      sums = new Map();
      writtenAt = now();
      try {
        await db.call(SERVICE, 'panel', 'record_traffic', { p: group });
      } catch (e) {
        console.error(e);
      }
    },
  };
}

export const postgresTrafficReader = (db: Database): TrafficReader => ({
  read: async (from, stepSeconds) =>
    JSON.parse(
      await db.call(SERVICE, 'panel', 'traffic_by_step', {
        since: new Date(from).toISOString(),
        step_seconds: stepSeconds,
      }),
    ) as StepTraffic[],
});
