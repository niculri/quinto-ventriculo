// «Costos de AWS»: month-to-date spend, forecast, previous month, and per-service breakdown (QV-F012).
import { useId } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import type { AwsCostsReport } from '@qv/schema';
import { ErrorWithRetry } from '../../../../shared/ui/Notice';
import { button, card } from '../../../../shared/ui/styles';
import { useAwsCosts } from '../../hooks/useAwsCosts';
import { awsCostsGroupStrings as s } from './strings/AwsCostsGroup.strings';

const usd = new Intl.NumberFormat('es-CL', {
  style: 'currency',
  currency: 'USD',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

function CostsBody({ report }: { report: AwsCostsReport }) {
  const projected = report.forecastUsd ?? report.monthToDateUsd;
  const pct = Math.round((projected / report.budgetUsd) * 100);
  const warn = pct >= 80;
  return (
    <div className={`${card} space-y-4 p-4 sm:p-5`}>
      {warn ? (
        <p className="flex items-center gap-2 rounded-lg bg-danger/10 px-3 py-2 text-sm font-medium text-danger">
          <AlertTriangle className="size-4 shrink-0" aria-hidden="true" />
          <span>{s.nearBudget(usd.format(report.budgetUsd))}</span>
        </p>
      ) : null}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-lg border border-border/70 bg-bg p-3">
          <p className="text-xs text-muted">{s.monthToDate(report.monthLabel)}</p>
          <p className="mt-1 text-xl font-semibold text-ink tabular-nums">
            {usd.format(report.monthToDateUsd)}
          </p>
        </div>
        <div className="rounded-lg border border-border/70 bg-bg p-3">
          <p className="text-xs text-muted">{s.forecast}</p>
          <p className="mt-1 text-xl font-semibold text-ink tabular-nums">
            {report.forecastUsd === null ? s.noForecast : usd.format(report.forecastUsd)}
          </p>
          <p className={`mt-0.5 text-xs ${warn ? 'font-medium text-danger' : 'text-muted'}`}>
            {s.budgetNote(usd.format(report.budgetUsd), pct)}
          </p>
        </div>
        <div className="rounded-lg border border-border/70 bg-bg p-3">
          <p className="text-xs text-muted">{s.previousMonth}</p>
          <p className="mt-1 text-xl font-semibold text-ink tabular-nums">
            {usd.format(report.previousMonthUsd)}
          </p>
        </div>
      </div>
      {report.services.length === 0 ? (
        <p className="text-sm text-muted">{s.empty}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="text-xs font-medium text-muted">
                <th className="pb-2 pr-3">{s.columns.service}</th>
                <th className="px-2 pb-2 text-right">{s.columns.amount}</th>
                <th className="pb-2 pl-2 text-right">{s.columns.share}</th>
              </tr>
            </thead>
            <tbody>
              {report.services.map((row) => {
                const share = Math.round(
                  (row.amountUsd / Math.max(report.monthToDateUsd, 0.01)) * 100,
                );
                return (
                  <tr key={row.service} className="border-t border-border/60">
                    <td className="py-2 pr-3 text-ink">{row.service}</td>
                    <td className="px-2 py-2 text-right font-medium tabular-nums">
                      {usd.format(row.amountUsd)}
                    </td>
                    <td className="py-2 pl-2 text-right text-muted tabular-nums">{`${share} %`}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export function AwsCostsGroup() {
  const id = useId();
  const costs = useAwsCosts();
  return (
    <section aria-labelledby={id} className="mt-8">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-border/80 pb-2.5">
        <h2 id={id} className="text-xs font-semibold tracking-wider text-muted uppercase">
          {s.title}
        </h2>
        <button
          type="button"
          className={`${button.base} ${button.small}`}
          onClick={() => {
            void costs.refetch();
          }}
          disabled={costs.isFetching}
        >
          <RefreshCw
            className={`size-3.5 ${costs.isFetching ? 'motion-safe:animate-spin' : ''}`}
            aria-hidden="true"
          />
          {s.refresh}
        </button>
      </div>
      {costs.isError ? (
        <ErrorWithRetry error={costs.error} onRetry={() => void costs.refetch()} />
      ) : costs.data ? (
        <CostsBody report={costs.data} />
      ) : (
        <p className="text-sm text-muted">{s.loading}</p>
      )}
    </section>
  );
}
