// What CloudWatch keeps of the site: CloudFront's requests, the API's machine and the database.
import { GetMetricStatisticsCommand } from '@aws-sdk/client-cloudwatch';
import type { CloudWatchClient, Statistic } from '@aws-sdk/client-cloudwatch';
import type { ServersReport } from '@qv/schema/http';
import type { ServerMetricsReader, Steps } from '../../ports/servers';

export interface CloudWatchSettings {
  /** In the site's region. */
  near: CloudWatchClient;
  /** In the region where CloudFront leaves its own, whatever the site's is. */
  global: CloudWatchClient;
  /** Of what the machine says about itself. */
  namespace: string;
  instance: string;
  distribution: string;
  databaseHost: string;
}

type Line = (number | null)[];
type Ask = (metric: string, statistic: Statistic) => Promise<Line>;

function lineOf(
  points: { Timestamp?: Date | undefined; [statistic: string]: unknown }[],
  statistic: Statistic,
  steps: Steps,
): Line {
  const line: Line = Array.from({ length: steps.count }, () => null);
  for (const p of points) {
    const step = Math.floor((p.Timestamp!.getTime() - steps.from) / (steps.seconds * 1000));
    if (step >= 0 && step < steps.count) line[step] = p[statistic] as number;
  }
  return line;
}

const asking =
  (
    client: CloudWatchClient,
    namespace: string,
    dimensions: Record<string, string>,
    steps: Steps,
  ): Ask =>
  async (metric, statistic) => {
    const { Datapoints } = await client.send(
      new GetMetricStatisticsCommand({
        Namespace: namespace,
        MetricName: metric,
        Dimensions: Object.entries(dimensions).map(([Name, Value]) => ({ Name, Value })),
        StartTime: new Date(steps.from),
        EndTime: new Date(steps.from + steps.count * steps.seconds * 1000),
        Period: steps.seconds,
        Statistics: [statistic],
      }),
    );
    return lineOf((Datapoints ?? []) as Parameters<typeof lineOf>[0], statistic, steps);
  };

/** «name.x.region.rds.amazonaws.com», or «name.cluster-x…» for a cluster. */
function databaseDimensions(host: string): Record<string, string> {
  const [name, next] = host.split('.') as [string, string];
  return next.startsWith('cluster-')
    ? { DBClusterIdentifier: name }
    : { DBInstanceIdentifier: name };
}

/** Each figure of a part at once. */
async function together<T extends Record<string, Promise<Line>>>(
  lines: T,
): Promise<Record<keyof T, Line>> {
  const all = await Promise.all(Object.entries(lines).map(async ([k, line]) => [k, await line]));
  return Object.fromEntries(all) as Record<keyof T, Line>;
}

async function orNull<T>(part: Promise<T>): Promise<T | null> {
  try {
    return await part;
  } catch (e) {
    console.error(e);
    return null;
  }
}

export function cloudWatchServers(op: CloudWatchSettings): ServerMetricsReader {
  const site = (steps: Steps): Promise<NonNullable<ServersReport['site']>> => {
    const ask = asking(
      op.global,
      'AWS/CloudFront',
      { DistributionId: op.distribution, Region: 'Global' },
      steps,
    );
    return together({
      requests: ask('Requests', 'Sum'),
      bytes: ask('BytesDownloaded', 'Sum'),
      errorRate: ask('5xxErrorRate', 'Average'),
    });
  };
  const machine = (steps: Steps): Promise<NonNullable<ServersReport['machine']>> => {
    const ask = asking(op.near, 'AWS/EC2', { InstanceId: op.instance }, steps);
    const own = asking(op.near, op.namespace, {}, steps);
    return together({
      cpu: ask('CPUUtilization', 'Average'),
      cpuMax: ask('CPUUtilization', 'Maximum'),
      memory: own('MemoryUsed', 'Average'),
      disk: own('DiskUsed', 'Maximum'),
      up: own('ApiUp', 'Average').then((line) => line.map((v) => (v === null ? null : v * 100))),
      hoursWithoutCopy: own('HoursWithoutCopy', 'Minimum'),
      daysUnpatched: own('DaysUnpatched', 'Minimum'),
    });
  };
  const database = (steps: Steps): Promise<NonNullable<ServersReport['database']>> => {
    const ask = asking(op.near, 'AWS/RDS', databaseDimensions(op.databaseHost), steps);
    return together({
      cpu: ask('CPUUtilization', 'Average'),
      cpuMax: ask('CPUUtilization', 'Maximum'),
      connections: ask('DatabaseConnections', 'Maximum'),
      freeMemory: ask('FreeableMemory', 'Average'),
      freeDisk: ask('FreeStorageSpace', 'Minimum'),
    });
  };
  return {
    async read(steps) {
      const parts = [orNull(site(steps)), orNull(machine(steps)), orNull(database(steps))] as const;
      const [s, m, d] = await Promise.all(parts);
      return { site: s, machine: m, database: d };
    },
  };
}
