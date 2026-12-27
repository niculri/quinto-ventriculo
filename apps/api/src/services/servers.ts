// «Servidores» of the panel: what the cloud and the API measured in each step of the last day, week or month.
import { TRAFFIC_AREAS } from '@qv/schema/http';
import type { ApiTraffic, ServerRange, ServersReport } from '@qv/schema/http';
import type { Dependencies } from '../dependencies';
import type { Steps } from '../ports/servers';
import { TRAFFIC_BOUNDS } from '../ports/traffic';
import type { StepTraffic } from '../ports/traffic';
import { siteDay } from './usageReport';

const HOUR_S = 3600;
const DAY_MS = 86_400_000;
const PARTS = { day: { seconds: HOUR_S / 2, count: 48 }, week: { seconds: 3 * HOUR_S, count: 56 } };
const MONTH_DAYS = 30;

/** When a site day starts: 4:00 in Santiago, which is 3 or 4 hours behind. */
function startOfDay(day: string): number {
  const early = Date.parse(`${day}T07:00:00Z`);
  return siteDay(early) === day ? early : early + HOUR_S * 1000;
}

/** Up to the one of now; the month, by site days. */
export function stepsOf(range: ServerRange, now: number): Steps {
  if (range === 'month') {
    const from = startOfDay(siteDay(now)) - (MONTH_DAYS - 1) * DAY_MS;
    return { from, seconds: 24 * HOUR_S, count: MONTH_DAYS };
  }
  const { seconds, count } = PARTS[range];
  const last = Math.floor(now / (seconds * 1000)) * seconds * 1000;
  return { from: last - (count - 1) * seconds * 1000, seconds, count };
}

/** The time a share of the answers did not go over, between the two bounds where it falls. */
export function timeOf(took: readonly number[], share: number): number | null {
  const total = took.reduce((a, n) => a + n, 0);
  if (!total) return null;
  let left = share * total;
  for (const [i, bound] of TRAFFIC_BOUNDS.entries()) {
    const n = took[i]!;
    if (n > 0 && left <= n) {
      const low = i ? TRAFFIC_BOUNDS[i - 1]! : 0;
      return Math.round(low + ((bound - low) * left) / n);
    }
    left -= n;
  }
  return TRAFFIC_BOUNDS.at(-1)!;
}

function sumOf(rows: readonly StepTraffic[]): ApiTraffic {
  const took = Array.from({ length: TRAFFIC_BOUNDS.length + 1 }, (_, i) =>
    rows.reduce((a, r) => a + r.took[i]!, 0),
  );
  return {
    requests: rows.reduce((a, r) => a + r.requests, 0),
    errors: rows.reduce((a, r) => a + r.errors, 0),
    median: timeOf(took, 0.5),
    p95: timeOf(took, 0.95),
  };
}

function apiFigures(rows: readonly StepTraffic[], count: number): ServersReport['api'] {
  const students = rows.filter((r) => r.area !== 'panel');
  return {
    steps: Array.from({ length: count }, (_, i) => sumOf(students.filter((r) => r.step === i))),
    total: sumOf(students),
    areas: TRAFFIC_AREAS.map((area) => ({ area, ...sumOf(rows.filter((r) => r.area === area)) })),
  };
}

export interface ServersReader {
  read(range: ServerRange): Promise<ServersReport>;
}

/** So that going from one period to another and back does not ask again: AWS adds a point every five minutes. */
const KEPT_S = 60;

export function serversReader(
  deps: Pick<Dependencies, 'now' | 'serverMetrics' | 'trafficReader' | 'version'>,
): ServersReader {
  const kept = new Map<ServerRange, { at: number; report: ServersReport }>();
  return {
    async read(range) {
      const at = deps.now();
      const hit = kept.get(range);
      if (hit && at - hit.at < KEPT_S) return hit.report;
      const steps = stepsOf(range, at * 1000);
      const [metrics, traffic] = await Promise.all([
        deps.serverMetrics.read(steps),
        deps.trafficReader.read(steps.from, steps.seconds).catch((e: unknown) => {
          console.error(e);
          return null;
        }),
      ]);
      const report: ServersReport = {
        generatedAt: new Date(at * 1000).toISOString(),
        range,
        steps: Array.from({ length: steps.count }, (_, i) =>
          new Date(steps.from + i * steps.seconds * 1000).toISOString(),
        ),
        version: deps.version,
        ...metrics,
        api: traffic && apiFigures(traffic, steps.count),
      };
      kept.set(range, { at, report });
      return report;
    },
  };
}
