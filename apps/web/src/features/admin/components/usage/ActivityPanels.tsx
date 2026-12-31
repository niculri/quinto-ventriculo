// The dashboard's panels over time: active students (DAU, WAU, MAU), the minutes of study and reading, the new students
// and the page views, and the months. They show the last 30 or 90 days, as the page's period says.
import type { UsageActivity } from '@qv/schema';
import { longDay } from '../../model/usageChart';
import { shortDay } from '../../model/usage';
import { tickEvery } from '../../model/dashboard';
import type { Range } from '../../model/dashboard';
import { Panel } from '../dashboard/Panel';
import { TrendChart } from '../dashboard/TrendChart';
import { activityPanelsStrings as s } from './strings/ActivityPanels.strings';

const MONTH = new Intl.DateTimeFormat('es-CL', {
  month: 'short',
  year: '2-digit',
  timeZone: 'UTC',
});
const LONG_MONTH = new Intl.DateTimeFormat('es-CL', {
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});
const at = (day: string) => new Date(`${day}T12:00:00Z`);

function daysOf(activity: UsageActivity, range: Range) {
  const days = activity.days.slice(-range);
  return {
    days,
    labels: days.map((d) => longDay(d.day, false)),
    axis: days.map((d) => shortDay(d.day)),
    every: tickEvery(range),
  };
}

/** The students active each day as columns, under the lines of those active in the 7 and 30 days up to it. */
export function ActiveStudentsPanel({
  activity,
  range,
}: {
  activity: UsageActivity;
  range: Range;
}) {
  const { days, labels, axis, every } = daysOf(activity, range);
  return (
    <Panel title={s.active.title} hint={s.active.hint}>
      <TrendChart
        kind="combo"
        label={s.active.chart}
        labels={labels}
        axisLabels={axis}
        tickEvery={every}
        series={[
          {
            key: 'dau',
            label: s.active.dau,
            color: 'var(--brand)',
            mark: 'bar',
            values: days.map((d) => d.dau),
          },
          {
            key: 'wau',
            label: s.active.wau,
            color: 'var(--accent)',
            values: days.map((d) => d.wau),
          },
          {
            key: 'mau',
            label: s.active.mau,
            color: 'var(--studying)',
            values: days.map((d) => d.mau),
          },
        ]}
      />
    </Panel>
  );
}

export function TimePanel({ activity, range }: { activity: UsageActivity; range: Range }) {
  const { days, labels, axis, every } = daysOf(activity, range);
  return (
    <Panel title={s.time.title} hint={s.time.hint}>
      <TrendChart
        kind="bars"
        label={s.time.chart}
        labels={labels}
        axisLabels={axis}
        tickEvery={every}
        series={[
          {
            key: 'study',
            label: s.time.study,
            color: 'var(--brand)',
            values: days.map((d) => d.studyMinutes),
          },
          {
            key: 'reading',
            label: s.time.reading,
            color: 'var(--accent)',
            values: days.map((d) => d.readingMinutes),
          },
        ]}
      />
    </Panel>
  );
}

export function GrowthPanel({ activity, range }: { activity: UsageActivity; range: Range }) {
  const { days, labels, axis, every } = daysOf(activity, range);
  return (
    <Panel title={s.growth.title} hint={s.growth.hint}>
      <TrendChart
        kind="bars"
        label={s.growth.chart}
        labels={labels}
        axisLabels={axis}
        tickEvery={every}
        series={[
          {
            key: 'new',
            label: s.growth.newStudents,
            color: 'var(--ok)',
            values: days.map((d) => d.newStudents),
          },
        ]}
      />
    </Panel>
  );
}

export function MonthsPanel({ activity }: { activity: UsageActivity }) {
  const months = activity.months;
  return (
    <Panel title={s.months.title} hint={s.months.hint}>
      <TrendChart
        kind="bars"
        label={s.months.chart}
        labels={months.map((m) => LONG_MONTH.format(at(m.month)))}
        axisLabels={months.map((m) => MONTH.format(at(m.month)))}
        tickEvery={2}
        series={[
          {
            key: 'new',
            label: s.months.newStudents,
            color: 'var(--ok)',
            values: months.map((m) => m.newStudents),
          },
          {
            key: 'old',
            label: s.months.mau,
            color: 'var(--brand)',
            values: months.map((m) => m.mau - m.newStudents),
          },
        ]}
      />
    </Panel>
  );
}
