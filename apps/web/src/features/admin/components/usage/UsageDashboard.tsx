// The usage dashboard, by groups: the key figures, how much and how they use it, what they use most, and how the site
// runs. Two or three columns where the screen has room, one on a phone.
import { useState } from 'react';
import type { ReactNode } from 'react';
import type { Catalog, ClientErrorsReport, UsageActivity, UsageReport } from '@qv/schema';
import { formatDateTime } from '../../../../shared/lib/dates';
import { KPI_LABELS, NO_ACTIVITY, keyFigures } from '../../model/dashboard';
import type { Range } from '../../model/dashboard';
import { usageDashboardStrings as s } from './strings/UsageDashboard.strings';
import { KpiTile } from '../dashboard/KpiTile';
import { RangeSwitch } from '../dashboard/RangeSwitch';
import { ActiveStudentsPanel, GrowthPanel, MonthsPanel, TimePanel } from './ActivityPanels';
import { DevicesPanel, FrequencyPanel, HoursPanel, RetentionPanel } from './AudiencePanels';
import {
  AtlasPanel,
  CoursesPanel,
  DecksPanel,
  FunnelPanel,
  NotesPanel,
  QuizzesPanel,
  SectionsPanel,
} from './ContentPanels';
import { DailyPanel } from './DailyPanel';
import { ErrorsPanel, IngestPanel } from './OperationsPanels';
import { SignalsPanels } from './SignalsPanels';
import { AccessAuditGroup } from './AccessAuditGroup';
import { AwsCostsGroup } from './AwsCostsGroup';
import { ServersGroup } from './ServersGroup';
import { Group } from '../dashboard/Group';

const two = 'grid grid-cols-1 gap-4 xl:grid-cols-2';
const three = 'grid grid-cols-1 gap-4 md:grid-cols-2 2xl:grid-cols-3';

export interface DashboardData {
  report: UsageReport;
  activity: UsageActivity;
  catalog: Catalog;
  accounts: number | null;
}

type Errors = { data?: ClientErrorsReport | undefined; isError: boolean };

/** The first groups, also while the figures come (`data` null): the same frames, so nothing moves when they arrive. */
function Overview({
  data,
  errors,
  range,
}: {
  data: DashboardData | null;
  errors: Errors;
  range: Range;
}) {
  const total = errors.data ? errors.data.groups.reduce((t, g) => t + g.count, 0) : null;
  const figures = data ? keyFigures(data.activity, total) : null;
  const activity = data?.activity ?? NO_ACTIVITY;
  return (
    <>
      <Group title={s.groups.overview}>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {KPI_LABELS.map((label, i) => (
            <KpiTile key={label} label={label} kpi={figures?.[i] ?? null} />
          ))}
        </div>
      </Group>
      <Group title={s.groups.engagement}>
        <div className={two}>
          <ActiveStudentsPanel activity={activity} range={range} />
          <TimePanel activity={activity} range={range} />
          <GrowthPanel activity={activity} range={range} />
          <MonthsPanel activity={activity} />
        </div>
      </Group>
    </>
  );
}

export function UsageDashboard({
  data,
  errors,
  actions,
}: {
  data: DashboardData | null;
  errors: Errors;
  actions?: ReactNode;
}) {
  const [range, setRange] = useState<Range>(30);
  return (
    <>
      <div>
        <div className="sticky top-[calc(4rem+1px)] z-20 mt-4 flex flex-wrap items-center justify-between gap-2 border-b border-border/80 bg-bg/95 py-2.5 backdrop-blur-md">
          <p className="text-xs text-muted">
            {data ? s.updated(formatDateTime(data.report.generatedAt)) : '\u00a0'}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <RangeSwitch label={s.range} value={range} options={s.ranges} onChange={setRange} />
            {actions}
          </div>
        </div>
        <Overview data={data} errors={errors} range={range} />
        {data ? <Details data={data} errors={errors} range={range} /> : null}
      </div>
      {data ? <AccessAuditGroup /> : null}
      {data ? <AwsCostsGroup /> : null}
      {data ? <ServersGroup /> : null}
    </>
  );
}

function Details({ data, errors, range }: { data: DashboardData; errors: Errors; range: Range }) {
  const { report, activity, catalog, accounts } = data;
  return (
    <>
      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <RetentionPanel activity={activity} />
        <FrequencyPanel activity={activity} />
      </div>
      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <HoursPanel activity={activity} />
        <DevicesPanel activity={activity} />
      </div>
      <Group title={s.groups.daily}>
        <DailyPanel report={report} activity={activity} range={range} />
      </Group>
      <Group title={s.groups.content}>
        <div className={three}>
          <SectionsPanel activity={activity} />
          <CoursesPanel activity={activity} catalog={catalog} />
          <DecksPanel report={report} catalog={catalog} />
          <QuizzesPanel report={report} catalog={catalog} />
          <NotesPanel report={report} catalog={catalog} />
          <AtlasPanel report={report} />
        </div>
      </Group>
      <Group title={s.groups.signals}>
        <div className={three}>
          <SignalsPanels signals={report.opens?.signals} />
        </div>
      </Group>
      <Group title={s.groups.operations}>
        <div className={two}>
          <FunnelPanel report={report} accounts={accounts} />
          <ErrorsPanel errors={errors} />
        </div>
        <div className="mt-4">
          <IngestPanel activity={activity} report={report} />
        </div>
      </Group>
    </>
  );
}
