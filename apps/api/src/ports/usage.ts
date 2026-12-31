// What the API counts of how the site is used: opens and searches as anonymous points, the users' database figures and
// what happened each day.
import type { DailyFigures, SearchContext, UsageEventKind, UsageSignals } from '@qv/schema';
import type { UsageCloudflareFigures } from '@qv/schema/http';

export type UsageEvent =
  | { kind: UsageEventKind; path: string; context?: SearchContext }
  | { kind: 'click' | 'funnel'; path: string; context?: undefined }
  | { kind: 'friction'; path: string; context: string };

/** Never awaited and never fails: a point lost is better than an answer changed. */
export interface UsageRecorder {
  record(event: UsageEvent): void;
}

export interface OpenCounts {
  hourly: { hour: string; kind: UsageEventKind; count: number }[];
  items: { kind: 'note' | 'deck' | 'quiz'; path: string; count: number }[];
  searches: { context: string; count: number }[];
  signals?: UsageSignals | undefined;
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
  /** What the students did, day by day and over the last 30 days (`admin_activity_report()`). */
  activity(token: string): Promise<unknown>;
}

/** What happened on each of the last `ACTIVITY_DAYS`, over everyone. */
export interface DailyFiguresReader {
  read(): Promise<DailyFigures[]>;
}

export const NO_DAILY_FIGURES: DailyFiguresReader = {
  read: () => Promise.reject(new Error('The figures by day are not configured')),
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
  activity: () => Promise.reject(new Error('The usage figures are not configured')),
};

/**
 * «Uso» as the users' database keeps it, computed every 10 minutes: the row of admin_usage_snapshot() (null before the
 * first) and admin_refresh_usage(), which keeps the catalog's groups with their hash and computes it now.
 */
export interface UsageSnapshots {
  read(token: string): Promise<unknown>;
  refresh(token: string, groups: UsageGroups, hash: string): Promise<unknown>;
}

/** The Cloudflare part of «Uso», kept between visits (the Worker's cron writes it every 10 minutes). */
export interface UsageCloudflareStore {
  get(): Promise<unknown>;
  put(figures: UsageCloudflareFigures): Promise<void>;
}

export const NO_USAGE_CLOUDFLARE_STORE: UsageCloudflareStore = {
  get: () => Promise.resolve(null),
  put: () => Promise.resolve(),
};
