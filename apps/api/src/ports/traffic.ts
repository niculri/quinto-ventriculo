// What the API measures of itself: how many requests it answers, how many it fails and how long each takes.
import type { TrafficArea } from '@qv/schema/http';

/** In milliseconds: an answer counts in the first one it does not go over, or after them all. */
export const TRAFFIC_BOUNDS = [
  10, 25, 50, 75, 100, 150, 200, 300, 500, 750, 1000, 2000, 5000, 10_000,
] as const;

/** Never awaited and never fails, like the opens. */
export interface TrafficMeter {
  record(answer: { area: TrafficArea; status: number; ms: number }): void;
}

/** What one area answered in one step, counted from 0; `took` has one count for each bound and the last. */
export interface StepTraffic {
  step: number;
  area: TrafficArea;
  requests: number;
  errors: number;
  took: number[];
}

export interface TrafficReader {
  read(from: number, stepSeconds: number): Promise<StepTraffic[]>;
}

export const NO_TRAFFIC: TrafficMeter = { record: () => undefined };

export const NO_TRAFFIC_READER: TrafficReader = {
  read: () => Promise.reject(new Error('The traffic is not configured')),
};
