// The dashboard's panels on who comes and when: the devices, how many days they came, the hours of the week and the
// weekly cohorts that came back.
import type { UsageActivity } from '@qv/schema';
import { shortDay } from '../../model/usage';
import { Donut } from '../dashboard/Donut';
import { Heatmap } from '../dashboard/Heatmap';
import { Panel } from '../dashboard/Panel';
import { RankList } from '../dashboard/RankList';
import { RetentionGrid } from '../dashboard/RetentionGrid';
import { audiencePanelsStrings as s } from './strings/AudiencePanels.strings';

const COLORS = {
  phone: 'var(--brand)',
  computer: 'var(--accent)',
  tablet: 'var(--studying)',
} as const;
/** Days they came, grouped: once, a few times, weekly, more. */
const BUCKETS = [
  [1, 1],
  [2, 3],
  [4, 7],
  [8, 14],
  [15, 30],
] as const;
const HOURS = Array.from({ length: 24 }, (_, h) => String(h));

export function DevicesPanel({ activity }: { activity: UsageActivity }) {
  return (
    <Panel title={s.devices.title} hint={s.devices.hint}>
      <Donut
        label={s.devices.chart}
        center={s.devices.center}
        slices={activity.devices.map((d) => ({
          key: d.device,
          label: s.devices.names[d.device],
          value: d.pageViews,
          color: COLORS[d.device],
        }))}
      />
    </Panel>
  );
}

export function FrequencyPanel({ activity }: { activity: UsageActivity }) {
  return (
    <Panel title={s.frequency.title} hint={s.frequency.hint}>
      <RankList
        label={s.frequency.list}
        empty={s.frequency.empty}
        keepOrder
        rows={BUCKETS.map(([from, to]) => {
          const students = activity.frequency
            .filter((f) => f.days >= from && f.days <= to)
            .reduce((t, f) => t + f.students, 0);
          return {
            key: String(from),
            name: from === to ? s.frequency.once : s.frequency.days(from, to),
            value: students,
            detail: s.frequency.students(students),
          };
        })}
      />
    </Panel>
  );
}

export function HoursPanel({ activity }: { activity: UsageActivity }) {
  return (
    <Panel title={s.hours.title} hint={s.hours.hint}>
      <Heatmap
        label={s.hours.chart}
        rows={s.hours.days}
        columns={HOURS}
        values={activity.hours}
        describe={(day, hour, n) => s.hours.cell(s.hours.longDays[day]!, hour, n)}
      />
    </Panel>
  );
}

export function RetentionPanel({ activity }: { activity: UsageActivity }) {
  const cohorts = activity.retention.map((c) => ({
    key: c.week,
    name: shortDay(c.week),
    students: c.students,
    back: c.weeks,
  }));
  return (
    <Panel title={s.retention.title} hint={s.retention.hint}>
      {cohorts.length ? (
        <RetentionGrid
          label={s.retention.chart}
          cohorts={cohorts}
          weeks={8}
          headers={{
            cohort: s.retention.cohort,
            students: s.retention.students,
            week: s.retention.week,
          }}
        />
      ) : (
        <p className="text-sm text-muted">{s.retention.empty}</p>
      )}
    </Panel>
  );
}
