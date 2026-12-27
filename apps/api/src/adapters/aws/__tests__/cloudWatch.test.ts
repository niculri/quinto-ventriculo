// What the panel reads of CloudWatch, with clients that answer what the test says.
import type { CloudWatchClient } from '@aws-sdk/client-cloudwatch';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cloudWatchServers } from '../cloudWatch';

const FROM = Date.UTC(2026, 11, 27, 4);
const STEPS = { from: FROM, seconds: 1800, count: 3 };
interface Asked {
  Namespace: string;
  MetricName: string;
  Statistics: [string];
  Dimensions: { Name: string; Value: string }[];
}

/** Each metric has a figure in the second step, and one before the period, which does not count. */
function client(value: (asked: Asked) => number, asked: Asked[] = []) {
  const send = ({ input }: { input: Asked }) =>
    Promise.resolve().then(() => {
      asked.push(input);
      const figure = { [input.Statistics[0]]: value(input) };
      return {
        Datapoints: [
          { Timestamp: new Date(FROM + 1_800_000), ...figure },
          { Timestamp: new Date(FROM - 1), ...figure },
          { Timestamp: new Date(FROM + 5_400_000), ...figure },
        ],
      };
    });
  return { send } as unknown as CloudWatchClient;
}
const settings = {
  namespace: 'QV/test',
  instance: 'i-1',
  distribution: 'D1',
  databaseHost: 'base.abc.sa-west-1.rds.amazonaws.com',
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe('cloudWatchServers', () => {
  it('puts each figure in its step, and nothing in those without one', async () => {
    const asked: Asked[] = [];
    const near = client((a) => (a.MetricName === 'ApiUp' ? 1 : 7), asked);
    const report = await cloudWatchServers({
      ...settings,
      near,
      global: client(() => 90, asked),
    }).read(STEPS);
    expect(report.site).toEqual({
      requests: [null, 90, null],
      bytes: [null, 90, null],
      errorRate: [null, 90, null],
    });
    expect(report.machine).toMatchObject({ cpu: [null, 7, null], up: [null, 100, null] });
    expect(report.database?.freeDisk).toEqual([null, 7, null]);
    const of = (namespace: string) => asked.find((a) => a.Namespace === namespace)!.Dimensions;
    expect(of('AWS/CloudFront')).toContainEqual({ Name: 'DistributionId', Value: 'D1' });
    expect(of('AWS/EC2')).toEqual([{ Name: 'InstanceId', Value: 'i-1' }]);
    expect(of('QV/test')).toEqual([]);
    expect(of('AWS/RDS')).toEqual([{ Name: 'DBInstanceIdentifier', Value: 'base' }]);
  });

  it('asks for a cluster by its own name', async () => {
    const asked: Asked[] = [];
    await cloudWatchServers({
      ...settings,
      databaseHost: 'base.cluster-abc.sa-west-1.rds.amazonaws.com',
      near: client(() => 1, asked),
      global: client(() => 1),
    }).read(STEPS);
    expect(asked.find((a) => a.Namespace === 'AWS/RDS')!.Dimensions).toEqual([
      { Name: 'DBClusterIdentifier', Value: 'base' },
    ]);
  });

  it('a part that fails is null, and one without figures is empty', async () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const report = await cloudWatchServers({
      ...settings,
      near: { send: () => Promise.resolve({}) } as unknown as CloudWatchClient,
      global: { send: () => Promise.reject(new Error('down')) } as unknown as CloudWatchClient,
    }).read(STEPS);
    expect(report.site).toBeNull();
    expect(report.machine?.up).toEqual([null, null, null]);
    expect(logged).toHaveBeenCalledOnce();
  });
});
