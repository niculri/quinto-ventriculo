// Made-up figures of the servers for the local demo: never random, so the page is the same twice.
import { TRAFFIC_AREAS } from '@qv/schema/http';
import type { ServerMetricsReader } from '../../ports/servers';
import { TRAFFIC_BOUNDS } from '../../ports/traffic';
import type { TrafficReader } from '../../ports/traffic';
import { resolved } from './resolved';

const wave = (i: number, base: number, swing: number) =>
  Math.max(0, Math.round(10 * (base + swing * Math.sin(i / 2.3))) / 10);

export const demoServers = (): ServerMetricsReader => ({
  read: ({ count }) =>
    resolved(() => {
      const line = (base: number, swing: number) =>
        Array.from({ length: count }, (_, i) => wave(i, base, swing));
      const flat = (value: number) => line(value, 0);
      return {
        site: {
          requests: line(2400, 1500).map(Math.round),
          bytes: line(180e6, 90e6),
          errorRate: flat(0),
        },
        machine: {
          cpu: line(6, 3),
          cpuMax: line(18, 9),
          memory: line(41, 2),
          disk: flat(17),
          up: flat(100),
          hoursWithoutCopy: flat(5),
          daysUnpatched: flat(2),
        },
        database: {
          cpu: line(8, 4),
          cpuMax: line(24, 14),
          connections: line(12, 4).map(Math.round),
          freeMemory: line(620e6, 40e6),
          freeDisk: flat(15.2e9),
        },
      };
    }),
});

export const demoTraffic = (): TrafficReader => ({
  read: () =>
    resolved(() =>
      Array.from({ length: 56 }, (_, step) =>
        TRAFFIC_AREAS.map((area, i) => {
          const requests = Math.round(wave(step, 240, 150) / (i + 1));
          const slow = Math.round(requests / 20);
          return {
            step,
            area,
            requests,
            errors: step % 17 === 0 ? 1 : 0,
            took: [...TRAFFIC_BOUNDS, null].map((_, k) =>
              k === 1 ? requests - slow : k === 5 + i ? slow : 0,
            ),
          };
        }),
      ).flat(),
    ),
});
