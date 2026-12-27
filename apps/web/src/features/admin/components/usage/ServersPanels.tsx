// The panels of «Servidores»: whether everything answers, the requests, the API's times, its machine and the database.
import type { ReactNode } from 'react';
import type { ServersReport } from '@qv/schema';
import {
  bytes,
  chartOf,
  count,
  failedShare,
  lastOf,
  maxOf,
  meanOf,
  milliseconds,
  minOf,
  percent,
  sumOf,
} from '../../model/servers';
import type { Line } from '../../model/servers';
import { Figure } from '../dashboard/Figure';
import { Panel } from '../dashboard/Panel';
import { RankList } from '../dashboard/RankList';
import { TrendChart } from '../dashboard/TrendChart';
import { serversPanelsStrings as s } from './strings/ServersPanels.strings';

type Report = { report: ServersReport | null };

/** A panel of one part of the report: as tall while it loads, and saying so when it could not be read. */
function PartPanel<T>({
  title,
  hint,
  report,
  part,
  children,
}: {
  title: string;
  hint: string;
  report: ServersReport | null;
  part: T | null | undefined;
  children: (part: T, report: ServersReport) => ReactNode;
}) {
  return (
    <Panel title={title} hint={hint}>
      {report && part ? (
        children(part, report)
      ) : (
        <p className="min-h-64 text-sm text-muted">{report ? s.unavailable : s.loading}</p>
      )}
    </Panel>
  );
}

const Figures = ({ children }: { children: ReactNode }) => (
  <div className="mb-4 grid grid-cols-2 gap-4 sm:grid-cols-4">{children}</div>
);

interface ChartLine {
  key: string;
  label: string;
  color: string;
  values: Line;
}

function LinesOf({
  report,
  label,
  lines,
  kind = 'line',
  format,
}: {
  report: ServersReport;
  label: string;
  lines: ChartLine[];
  kind?: 'line' | 'bars';
  format: (value: number) => string;
}) {
  const chart = chartOf(
    report,
    lines.map((l) => l.values),
  );
  if (!chart) return <p className="text-sm text-muted">{s.empty}</p>;
  const { cut, ...axis } = chart;
  return (
    <TrendChart
      {...axis}
      kind={kind}
      label={label}
      minStep={5}
      format={format}
      series={lines.map((l) => ({ ...l, values: cut(l.values) }))}
    />
  );
}

export function StatePanel({ report }: Report) {
  const machine = report?.machine;
  const since = (line: Line | undefined, write: (n: string) => string) => {
    const value = lastOf(line ?? []);
    return value === null ? count(null) : write(count(value));
  };
  return (
    <Panel title={s.state.title} hint={s.state.hint} className="xl:col-span-2">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Figure label={s.state.up} value={percent(meanOf(machine?.up ?? []))} />
        <Figure label={s.state.copy} value={since(machine?.hoursWithoutCopy, s.state.hours)} />
        <Figure label={s.state.patches} value={since(machine?.daysUnpatched, s.state.days)} />
        <Figure label={s.state.version} value={report?.version ?? count(null)} />
      </div>
    </Panel>
  );
}

export function SitePanel({ report }: Report) {
  return (
    <PartPanel title={s.site.title} hint={s.site.hint} report={report} part={report?.site}>
      {(site, r) => (
        <>
          <Figures>
            <Figure label={s.site.requests} value={count(sumOf(site.requests))} />
            <Figure label={s.site.sent} value={bytes(sumOf(site.bytes))} />
            <Figure label={s.site.failed} value={percent(failedShare(site))} />
          </Figures>
          <LinesOf
            report={r}
            kind="bars"
            label={s.site.chart}
            format={count}
            lines={[
              {
                key: 'requests',
                label: s.site.requests,
                color: 'var(--area-health)',
                values: site.requests,
              },
            ]}
          />
        </>
      )}
    </PartPanel>
  );
}

export function ApiPanel({ report }: Report) {
  return (
    <PartPanel title={s.api.title} hint={s.api.hint} report={report} part={report?.api}>
      {(api, r) => (
        <>
          <Figures>
            <Figure label={s.api.requests} value={count(api.total.requests)} />
            <Figure
              label={s.api.errors}
              value={count(api.total.errors)}
              tone={api.total.errors ? 'text-danger' : ''}
            />
            <Figure label={s.api.median} value={milliseconds(api.total.median)} />
            <Figure label={s.api.p95} value={milliseconds(api.total.p95)} />
          </Figures>
          <LinesOf
            report={r}
            label={s.api.chart}
            format={milliseconds}
            lines={[
              {
                key: 'median',
                label: s.api.median,
                color: 'var(--brand)',
                values: api.steps.map((t) => t.median),
              },
              {
                key: 'p95',
                label: s.api.p95,
                color: 'var(--accent)',
                values: api.steps.map((t) => t.p95),
              },
            ]}
          />
        </>
      )}
    </PartPanel>
  );
}

export function ApiAreasPanel({ report }: Report) {
  return (
    <PartPanel title={s.areas.title} hint={s.areas.hint} report={report} part={report?.api}>
      {(api) => (
        <RankList
          keepOrder
          label={s.areas.title}
          empty={s.empty}
          rows={api.areas.map((a) => ({
            key: a.area,
            name: s.areas.names[a.area],
            value: a.requests,
            detail: s.areas.slow(milliseconds(a.p95)),
          }))}
        />
      )}
    </PartPanel>
  );
}

export function MachinePanel({ report }: Report) {
  return (
    <PartPanel title={s.machine.title} hint={s.machine.hint} report={report} part={report?.machine}>
      {(m, r) => (
        <>
          <Figures>
            <Figure label={s.machine.cpu} value={percent(meanOf(m.cpu))} />
            <Figure label={s.machine.cpuMax} value={percent(maxOf(m.cpuMax))} />
            <Figure label={s.machine.memory} value={percent(lastOf(m.memory))} />
            <Figure label={s.machine.disk} value={percent(lastOf(m.disk))} />
          </Figures>
          <LinesOf
            report={r}
            label={s.machine.chart}
            format={percent}
            lines={[
              { key: 'cpu', label: s.machine.cpu, color: 'var(--brand)', values: m.cpu },
              { key: 'memory', label: s.machine.memory, color: 'var(--accent)', values: m.memory },
              { key: 'disk', label: s.machine.disk, color: 'var(--studying)', values: m.disk },
            ]}
          />
        </>
      )}
    </PartPanel>
  );
}

export function DatabasePanel({ report }: Report) {
  return (
    <PartPanel
      title={s.database.title}
      hint={s.database.hint}
      report={report}
      part={report?.database}
    >
      {(d, r) => (
        <>
          <Figures>
            <Figure label={s.database.cpu} value={percent(meanOf(d.cpu))} />
            <Figure label={s.database.connections} value={count(maxOf(d.connections))} />
            <Figure label={s.database.memory} value={bytes(minOf(d.freeMemory))} />
            <Figure label={s.database.disk} value={bytes(lastOf(d.freeDisk))} />
          </Figures>
          <LinesOf
            report={r}
            label={s.database.chart}
            format={percent}
            lines={[
              { key: 'cpu', label: s.database.cpu, color: 'var(--brand)', values: d.cpu },
              { key: 'cpuMax', label: s.database.cpuMax, color: 'var(--accent)', values: d.cpuMax },
            ]}
          />
        </>
      )}
    </PartPanel>
  );
}
