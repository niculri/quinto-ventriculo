// Zod schemas of «Uso» → «Servidores»: how the site runs on AWS, step by step over a day, a week or a month.
import { z } from 'zod';

export const SERVER_RANGES = ['day', 'week', 'month'] as const;
export type ServerRange = (typeof SERVER_RANGES)[number];
export const ServersQuery = z.object({ range: z.enum(SERVER_RANGES) });

/** One figure for each step of the report; null where there is none (the machine was not there yet, or did not say). */
const Line = z.array(z.number().nonnegative().nullable());
const Count = z.number().int().nonnegative();

/** Requests that reached the API, and how long it took to answer them, in milliseconds (null without any). */
export const ApiTraffic = z.object({
  requests: Count,
  errors: Count,
  median: z.number().nonnegative().nullable(),
  p95: z.number().nonnegative().nullable(),
});
export type ApiTraffic = z.infer<typeof ApiTraffic>;

export const TRAFFIC_AREAS = ['material', 'student', 'panel'] as const;
export type TrafficArea = (typeof TRAFFIC_AREAS)[number];

/** Each part is null when it could not be read. */
export const ServersReport = z.object({
  generatedAt: z.iso.datetime(),
  range: z.enum(SERVER_RANGES),
  /** When each step starts, oldest first. */
  steps: z.array(z.iso.datetime()),
  version: z.string().nullable(),
  /** CloudFront: everything the browsers ask for, the pages, the photos and the API. */
  site: z.object({ requests: Line, bytes: Line, errorRate: Line }).nullable(),
  /** In percent, but `hoursWithoutCopy` and `daysUnpatched`. */
  machine: z
    .object({
      cpu: Line,
      cpuMax: Line,
      memory: Line,
      disk: Line,
      up: Line,
      hoursWithoutCopy: Line,
      daysUnpatched: Line,
    })
    .nullable(),
  /** `cpu` in percent, the memory and the disk that are free in bytes. */
  database: z
    .object({ cpu: Line, cpuMax: Line, connections: Line, freeMemory: Line, freeDisk: Line })
    .nullable(),
  api: z
    .object({
      /** What the students ask for: the panel's own requests are slow and few. */
      steps: z.array(ApiTraffic),
      total: ApiTraffic,
      areas: z.array(ApiTraffic.extend({ area: z.enum(TRAFFIC_AREAS) })),
    })
    .nullable(),
});
export type ServersReport = z.infer<typeof ServersReport>;
