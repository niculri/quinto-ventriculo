// The dashboard's panels on how the site runs: the errors the browsers sent, the events it records each day and the
// requests to the Worker against what the plan includes.
import { Link } from 'react-router';
import { WORKER_MONTHLY_REQUESTS } from '@qv/schema';
import type { ClientErrorsReport, UsageActivity, UsageReport } from '@qv/schema';
import { paths } from '../../../../shared/lib/paths';
import { NUMBER, shortDay } from '../../model/usage';
import { longDay } from '../../model/usageChart';
import { sumOver } from '../../model/dashboard';
import { clientErrorsStrings } from '../../model/strings/clientErrors.strings';
import { Panel } from '../dashboard/Panel';
import { RankList } from '../dashboard/RankList';
import { TrendChart } from '../dashboard/TrendChart';
import { operationsPanelsStrings as s } from './strings/OperationsPanels.strings';

const PERCENT = new Intl.NumberFormat('es-CL', {
  style: 'percent',
  maximumFractionDigits: 1,
});

function Figure({ label, value, tone = '' }: { label: string; value: string; tone?: string }) {
  return (
    <div className="min-w-0">
      <p className="truncate text-xs text-muted">{label}</p>
      <p className={`text-xl font-semibold tabular-nums ${tone || 'text-ink'}`}>{value}</p>
    </div>
  );
}

export function ErrorsPanel({
  errors,
}: {
  errors: { data?: ClientErrorsReport | undefined; isError: boolean };
}) {
  const groups = errors.data?.groups ?? [];
  const total = groups.reduce((t, g) => t + g.count, 0);
  const all = (
    <Link to={paths.adminErrors} className="text-xs font-medium text-brand hover:underline">
      {s.errors.all}
    </Link>
  );
  return (
    <Panel title={s.errors.title} hint={s.errors.hint} aside={all}>
      {errors.isError ? (
        <p className="text-sm text-muted">{s.errors.failed}</p>
      ) : !errors.data ? (
        <p className="text-sm text-muted">{s.errors.loading}</p>
      ) : (
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-4">
            <Figure
              label={s.errors.total}
              value={NUMBER.format(total)}
              tone={total ? 'text-danger' : ''}
            />
            <Figure label={s.errors.groups} value={NUMBER.format(groups.length)} />
          </div>
          <RankList
            label={s.errors.list}
            empty={s.errors.empty}
            limit={5}
            rows={groups.map((g, i) => ({
              key: `${g.kind}-${g.page}-${String(i)}`,
              name: g.message || clientErrorsStrings.kinds[g.kind],
              where: `${clientErrorsStrings.kinds[g.kind]} · ${g.page}`,
              value: g.count,
            }))}
          />
        </div>
      )}
    </Panel>
  );
}

export function IngestPanel({
  activity,
  report,
}: {
  activity: UsageActivity;
  report: UsageReport;
}) {
  const days = activity.days.slice(-30);
  const events = sumOver(days, 'events');
  const active = days.at(-1)?.mau ?? 0;
  const answers = report.totals.last30.ankiAnswers;
  return (
    <Panel title={s.ingest.title} hint={s.ingest.hint}>
      <div className="mb-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Figure label={s.ingest.total} value={NUMBER.format(events)} />
        <Figure
          label={s.ingest.answers}
          value={typeof answers === 'number' ? NUMBER.format(answers) : '—'}
        />
        <Figure
          label={s.ingest.perStudent}
          value={active ? NUMBER.format(Math.round(events / active)) : '—'}
        />
      </div>
      <TrendChart
        kind="bars"
        label={s.ingest.chart}
        labels={days.map((d) => longDay(d.day, false))}
        axisLabels={days.map((d) => shortDay(d.day))}
        tickEvery={7}
        series={[
          {
            key: 'events',
            label: s.ingest.events,
            color: 'var(--area-basic)',
            values: days.map((d) => d.events),
          },
        ]}
      />
    </Panel>
  );
}

export function WorkerPanel({ report }: { report: UsageReport }) {
  const days = report.workerRequests;
  const total = days?.reduce((t, d) => t + d.requests, 0) ?? 0;
  const share = total / WORKER_MONTHLY_REQUESTS;
  return (
    <Panel
      title={s.worker.title}
      hint={
        days
          ? s.worker.of(
              NUMBER.format(total),
              NUMBER.format(WORKER_MONTHLY_REQUESTS),
              PERCENT.format(share),
            )
          : undefined
      }
    >
      {days ? (
        <TrendChart
          kind="bars"
          label={s.worker.chart}
          labels={days.map((d) => longDay(d.day, false))}
          axisLabels={days.map((d) => shortDay(d.day))}
          tickEvery={7}
          series={[
            {
              key: 'requests',
              label: s.worker.requests,
              color: share >= 0.8 ? 'var(--danger)' : 'var(--area-health)',
              values: days.map((d) => d.requests),
            },
          ]}
        />
      ) : (
        <p className="text-sm text-muted">{s.worker.unavailable}</p>
      )}
    </Panel>
  );
}
