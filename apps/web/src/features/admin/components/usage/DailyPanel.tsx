// Any figure of the site day by day, as columns: the list on the corner says which.
import { useState } from 'react';
import type { UsageActivity, UsageReport } from '@qv/schema';
import { Select } from '../../../../shared/ui/Select';
import { dailyOptions, dailyValues } from '../../model/daily';
import type { DailyMetric } from '../../model/daily';
import { tickEvery } from '../../model/dashboard';
import type { Range } from '../../model/dashboard';
import { dailyStrings } from '../../model/strings/daily.strings';
import { NUMBER, shortDay } from '../../model/usage';
import { longDay } from '../../model/usageChart';
import { Figure } from '../dashboard/Figure';
import { Panel } from '../dashboard/Panel';
import { TrendChart } from '../dashboard/TrendChart';
import { dailyPanelStrings as s } from './strings/DailyPanel.strings';

export function DailyPanel({
  report,
  activity,
  range,
}: {
  report: UsageReport;
  activity: UsageActivity;
  range: Range;
}) {
  const [metric, setMetric] = useState<DailyMetric>('dau');
  const days = activity.days.slice(-range);
  const values = dailyValues(report, days, metric);
  const name = dailyStrings.metrics[metric];
  const mean = values.reduce((a, v) => a + v, 0) / Math.max(1, values.length);
  return (
    <Panel
      title={name}
      hint={s.hint}
      aside={
        <Select
          label={s.figure}
          value={metric}
          options={dailyOptions(report)}
          onChange={setMetric}
          className="w-full sm:w-72"
        />
      }
    >
      <div className="mb-4 grid grid-cols-3 gap-4">
        <Figure label={s.today} value={NUMBER.format(values.at(-1)!)} />
        <Figure label={s.mean} value={NUMBER.format(Math.round(mean * 10) / 10)} />
        <Figure label={s.best} value={NUMBER.format(Math.max(0, ...values))} />
      </div>
      <TrendChart
        kind="bars"
        label={s.chart(name)}
        labels={days.map((d) => longDay(d.day, false))}
        axisLabels={days.map((d) => shortDay(d.day))}
        tickEvery={tickEvery(range)}
        series={[{ key: metric, label: name, color: 'var(--brand)', values }]}
      />
    </Panel>
  );
}
