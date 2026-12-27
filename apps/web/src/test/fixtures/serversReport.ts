// A report of the servers with two steps, to build the one a test needs.
import type { ServersReport } from '@qv/schema';

const answers = { requests: 200, errors: 0, median: 18, p95: 101 };

export const serversReport = (over: Partial<ServersReport> = {}): ServersReport => ({
  generatedAt: '2026-12-27T18:40:00.000Z',
  range: 'day',
  steps: ['2026-12-27T18:00:00.000Z', '2026-12-27T18:30:00.000Z'],
  version: 'v1',
  site: { requests: [1000, 500], bytes: [2e9, 1e9], errorRate: [0, 0] },
  machine: {
    cpu: [5, 7],
    cpuMax: [20, 27],
    memory: [40, 41],
    disk: [17, 17],
    up: [100, 100],
    hoursWithoutCopy: [4, 5],
    daysUnpatched: [1, 1],
  },
  database: {
    cpu: [8, 10],
    cpuMax: [30, 40],
    connections: [9, 12],
    freeMemory: [600e6, 580e6],
    freeDisk: [15.2e9, 15.2e9],
  },
  api: {
    steps: [answers, answers],
    total: { ...answers, requests: 400 },
    areas: [
      { area: 'material', ...answers },
      { area: 'student', ...answers },
      { area: 'panel', ...answers },
    ],
  },
  ...over,
});
