// «Día por día» without React: the figures its list offers and their value on each day.
import type { ActivityDay, DailyFigures, UsageReport } from '@qv/schema';
import { dailyStrings as s } from './strings/daily.strings';

type FromActivity = 'dau' | 'studyMinutes' | 'readingMinutes' | 'pageViews';
type FromDaily = Exclude<keyof DailyFigures, 'day'>;
export type DailyMetric = FromActivity | FromDaily;

const FROM_ACTIVITY: readonly DailyMetric[] = [
  'dau',
  'studyMinutes',
  'readingMinutes',
  'pageViews',
];
const ORDER: readonly DailyMetric[] = [
  'accounts',
  'dau',
  'studying',
  'cards',
  'newCards',
  'quizAnswers',
  'roundsStarted',
  'roundsFinished',
  'studyMinutes',
  'readingMinutes',
  'pageViews',
  'notes',
  'decks',
  'quizzes',
  'searches',
  'plates',
  'atlasSearches',
  'reports',
  'errors',
];

/** Without the figures by day, only what the activity knows. */
export const dailyOptions = (report: UsageReport) =>
  ORDER.filter((m) => report.daily !== null || FROM_ACTIVITY.includes(m)).map((value) => ({
    value,
    label: s.metrics[value],
  }));

export function dailyValues(
  report: UsageReport,
  days: readonly ActivityDay[],
  metric: DailyMetric,
): number[] {
  if (FROM_ACTIVITY.includes(metric)) return days.map((d) => d[metric as FromActivity]);
  const byDay = new Map(report.daily?.map((d) => [d.day, d[metric as FromDaily]]));
  return days.map((d) => byDay.get(d.day) ?? 0);
}
