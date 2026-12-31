// «Administración» → «Uso»: how much the site is used, in figures of 5 students or more, never who.
import type { ReactNode } from 'react';
import { RefreshCw } from 'lucide-react';
import { Link } from 'react-router';
import type { Catalog, UsageReport } from '@qv/schema';
import { paths } from '../../../shared/lib/paths';
import { ErrorWithRetry } from '../../../shared/ui/Notice';
import { button } from '../../../shared/ui/styles';
import { useCatalog } from '../../catalog/hooks/useCatalog';
import { AdminSectionTitle } from '../components/AdminSectionTitle';
import { UsageChart } from '../components/usage/UsageChart';
import { UsageDetails } from '../components/usage/UsageDetails';
import { UsageSummary } from '../components/usage/UsageSummary';
import { UsageDashboard } from '../components/usage/UsageDashboard';
import { useAccessReport } from '../hooks/useAccess';
import { useClientErrors } from '../hooks/useClientErrors';
import { Notice } from '../../../shared/ui/Notice';
import { useRefreshUsage, useUsageReport } from '../hooks/useUsageReport';
import { accountCount } from '../model/access';
import { usagePageStrings as s } from './strings/UsagePage.strings';

export function UsagePage() {
  const usage = useUsageReport();
  const catalog = useCatalog();
  const access = useAccessReport();
  const errors = useClientErrors(30);
  const recompute = useRefreshUsage();
  const data =
    usage.data && catalog.data && access.data
      ? {
          usage: usage.data,
          catalog: catalog.data,
          accounts: access.data.openToDomain ? accountCount(access.data) : null,
        }
      : null;
  const refreshButton = (
    <button
      type="button"
      className={`${button.base} ${button.small}`}
      onClick={() => {
        recompute.mutate();
      }}
      disabled={!usage.data || recompute.isPending}
    >
      <RefreshCw
        className={`size-3.5 ${recompute.isPending ? 'motion-safe:animate-spin' : ''}`}
        aria-hidden="true"
      />
      {s.refresh}
    </button>
  );
  const inDashboard =
    !usage.isError && !catalog.isError && !access.isError && (!data || !!data.usage.activity);
  return (
    <>
      <AdminSectionTitle title={s.title}>
        {inDashboard ? null : (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">{refreshButton}</div>
        )}
      </AdminSectionTitle>
      <p className="mt-2 text-sm text-muted">
        {s.intro} {s.errorsBefore}
        <Link to={paths.adminErrors} className="font-medium text-brand hover:underline">
          {s.errors}
        </Link>
        .
      </p>
      {recompute.isError ? (
        <p role="alert" className="mt-2 text-sm text-danger">
          {s.refreshFailed}
        </p>
      ) : null}
      {usage.isError || catalog.isError || access.isError ? (
        <div className="mt-6">
          <ErrorWithRetry
            error={usage.error ?? catalog.error ?? access.error}
            onRetry={() => void Promise.all([usage.refetch(), catalog.refetch(), access.refetch()])}
          />
        </div>
      ) : (
        <Body data={data} errors={errors} refreshButton={refreshButton} />
      )}
    </>
  );
}

type Loaded = {
  usage: UsageReport;
  catalog: Catalog;
  accounts: number | null;
} | null;

/** The dashboard, also while it loads; the summary of before when the activity could not be read. */
function Body({
  data,
  errors,
  refreshButton,
}: {
  data: Loaded;
  errors: ReturnType<typeof useClientErrors>;
  refreshButton: ReactNode;
}) {
  if (!data || data.usage.activity) {
    return (
      <UsageDashboard
        data={
          data?.usage.activity
            ? {
                report: data.usage,
                activity: data.usage.activity,
                catalog: data.catalog,
                accounts: data.accounts,
              }
            : null
        }
        errors={errors}
        actions={refreshButton}
      />
    );
  }
  return (
    <>
      <div className="mt-6">
        <Notice tone="info" title={s.noActivity} />
      </div>
      <UsageSummary report={data.usage} />
      <UsageChart report={data.usage} />
      <UsageDetails report={data.usage} catalog={data.catalog} accounts={data.accounts} />
    </>
  );
}
