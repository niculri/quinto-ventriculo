// The usage dashboard without React: its key figures with their change against the period before, and the windows
// of days the charts show.
import type { ActivityDay, UsageActivity } from '@qv/schema';
import { NUMBER } from './usage';
import { dashboardStrings as s } from './strings/dashboard.strings';

export type Range = 7 | 14 | 30 | 90 | 180 | 365;

const TICKS: Record<Range, number> = { 7: 1, 14: 2, 30: 7, 90: 21, 180: 30, 365: 60 };

/** X-axis label spacing for a given day window so tick labels never crowd each other. */
export const tickEvery = (range: Range): number => TICKS[range];

const sum = (days: readonly ActivityDay[], key: keyof Omit<ActivityDay, 'day'>) =>
  days.reduce((t, d) => t + d[key], 0);

/** The percent change from `before` to `now`; null when there was nothing before. */
export const change = (now: number, before: number | undefined): number | null =>
  before === undefined || before === 0 ? null : (100 * (now - before)) / before;

/** The last `n` days and the `n` before them. */
export function windows(days: readonly ActivityDay[], n: number) {
  return {
    now: days.slice(-n),
    before: days.length >= 2 * n ? days.slice(-2 * n, -n) : null,
  };
}

const stickiness = (d: ActivityDay) => (d.mau ? (100 * d.dau) / d.mau : 0);

/** Average daily share of the month's students, over a window. */
function meanStickiness(days: readonly ActivityDay[]) {
  if (!days.length) return 0;
  return days.reduce((t, d) => t + stickiness(d), 0) / days.length;
}

export interface KpiFigures {
  key: string;
  label: string;
  value: string;
  change: number | null;
  against: string;
  trend: number[];
  lowerIsBetter?: boolean;
}

function totalOver(
  days: readonly ActivityDay[],
  key: 'newStudents' | 'studyMinutes' | 'readingMinutes',
  label: string,
): KpiFigures {
  const { now, before } = windows(days, 30);
  return {
    key,
    label,
    value: NUMBER.format(sum(now, key)),
    change: before ? change(sum(now, key), sum(before, key)) : null,
    against: before ? s.against.monthBefore : s.against.none,
    trend: now.map((d) => d[key]),
  };
}

/** The eight key figures; `errors` is the client errors of the last 30 days, null while they are not known. */
export function keyFigures(activity: UsageActivity, errors: number | null): KpiFigures[] {
  const days = activity.days;
  const last = days.at(-1);
  const at = (back: number) => days.at(-1 - back);
  const recent = days.slice(-30);
  const { now, before } = windows(days, 30);
  return [
    {
      key: 'dau',
      label: s.kpi.dau,
      value: NUMBER.format(last?.dau ?? 0),
      change: change(last?.dau ?? 0, at(7)?.dau),
      against: s.against.lastWeek,
      trend: recent.map((d) => d.dau),
    },
    {
      key: 'wau',
      label: s.kpi.wau,
      value: NUMBER.format(last?.wau ?? 0),
      change: change(last?.wau ?? 0, at(7)?.wau),
      against: s.against.weekBefore,
      trend: recent.map((d) => d.wau),
    },
    {
      key: 'mau',
      label: s.kpi.mau,
      value: NUMBER.format(last?.mau ?? 0),
      change: change(last?.mau ?? 0, at(30)?.mau),
      against: s.against.monthBefore,
      trend: days.slice(-90).map((d) => d.mau),
    },
    {
      key: 'stickiness',
      label: s.kpi.stickiness,
      value: s.percent(meanStickiness(now)),
      change: before ? change(meanStickiness(now), meanStickiness(before)) : null,
      against: before ? s.against.monthBefore : s.against.none,
      trend: recent.map(stickiness),
    },
    totalOver(days, 'newStudents', s.kpi.newStudents),
    totalOver(days, 'studyMinutes', s.kpi.study),
    totalOver(days, 'readingMinutes', s.kpi.reading),
    {
      key: 'errors',
      label: s.kpi.errors,
      value: errors === null ? '…' : NUMBER.format(errors),
      change: null,
      against: s.against.none,
      trend: [],
      lowerIsBetter: true,
    },
  ];
}

export const sumOver = sum;

/** The names of `keyFigures`, in its order, for the tiles while the figures come. */
export const KPI_LABELS = [
  s.kpi.dau,
  s.kpi.wau,
  s.kpi.mau,
  s.kpi.stickiness,
  s.kpi.newStudents,
  s.kpi.study,
  s.kpi.reading,
  s.kpi.errors,
] as const;

/** An activity with nothing, so the charts keep their place while the real one comes. */
export const NO_ACTIVITY: UsageActivity = {
  days: [],
  months: [],
  retention: [],
  devices: [],
  hours: [],
  sections: [],
  courses: [],
  sessions: {
    study: { sessions: 0, minutes: 0, cards: 0, students: 0 },
    reading: { sessions: 0, minutes: 0, students: 0 },
  },
  frequency: [],
};
