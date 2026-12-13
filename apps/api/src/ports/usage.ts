// What the API counts of how the site is used: opens and searches as anonymous points, the users' database figures and
// the Worker's own requests against what the plan includes.
import type { SearchContext, UsageEventKind, WorkerRequestDay } from '@qv/schema';

export interface UsageEvent {
  kind: UsageEventKind;
  path: string;
  context?: SearchContext;
}

/** Never awaited and never fails: a point lost is better than an answer changed. */
export interface UsageRecorder {
  record(event: UsageEvent): void;
}

export interface OpenCounts {
  hourly: { hour: string; kind: UsageEventKind; count: number }[];
  items: { kind: 'note' | 'deck' | 'quiz'; path: string; count: number }[];
  searches: { context: string; count: number }[];
}

export interface UsageOpensReader {
  read(): Promise<OpenCounts>;
}

/**
 * Each deck's unit, assessment and course, from the catalog: the users' database does not know the content. A type,
 * not an interface, so that it is the `Json` argument of `admin_usage()`.
 */
export type UsageGroups = {
  decks: Record<string, [string | null, string | null, string | null]>;
  quizzes: Record<string, [string | null, string | null]>;
};

export interface UsageStatsSource {
  stats(token: string, groups: UsageGroups): Promise<unknown>;
  /** The atlas' searches, plates opened and students (`admin_atlas_usage()`). */
  atlas(token: string): Promise<unknown>;
}

/** The Worker's requests of the last days, by UTC day: what Cloudflare counts against the plan. */
export interface WorkerRequestsReader {
  read(): Promise<WorkerRequestDay[]>;
}

export const NO_WORKER_REQUESTS: WorkerRequestsReader = {
  read: () => Promise.reject(new Error('The Worker requests are not configured')),
};

export const NO_USAGE_EVENTS: UsageRecorder = {
  record: () => undefined,
};

export const NO_USAGE_OPENS: UsageOpensReader = {
  read: () => Promise.reject(new Error('The opens are not configured')),
};

export const NO_USAGE_STATS: UsageStatsSource = {
  stats: () => Promise.reject(new Error('The usage figures are not configured')),
  atlas: () => Promise.reject(new Error('The usage figures are not configured')),
};
