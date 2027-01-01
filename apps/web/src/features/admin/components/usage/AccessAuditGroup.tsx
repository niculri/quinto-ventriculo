// «Descargas y actividad inusual»: per-student 7-day material download audit and anomaly alerts (C12).
import { useId } from 'react';
import { AlertTriangle, RefreshCw, ShieldCheck } from 'lucide-react';
import type { AccessAuditAccount, AccessAuditReport } from '@qv/schema';
import { formatDateTime } from '../../../../shared/lib/dates';
import { ErrorWithRetry } from '../../../../shared/ui/Notice';
import { button, card } from '../../../../shared/ui/styles';
import { useAccessAudit } from '../../hooks/useAccessAudit';
import { accessAuditGroupStrings as s } from './strings/AccessAuditGroup.strings';

function AuditRow({ row }: { row: AccessAuditAccount }) {
  return (
    <tr className="border-t border-border/60">
      <td className="py-2 pr-3 font-medium text-ink">
        <span className="break-all">{row.email}</span>
        {row.flagged ? (
          <span className="ml-2 inline-block rounded bg-danger/15 px-1.5 py-0.5 text-[11px] font-semibold text-danger">
            {s.badge}
          </span>
        ) : null}
      </td>
      <td className="px-2 py-2 text-right tabular-nums">{row.today}</td>
      <td className="px-2 py-2 text-right font-semibold tabular-nums">{row.last7d}</td>
      <td className="px-2 py-2 text-right text-muted tabular-nums">{row.notes}</td>
      <td className="px-2 py-2 text-right text-muted tabular-nums">{row.decks}</td>
      <td className="px-2 py-2 text-right text-muted tabular-nums">{row.cards}</td>
      <td className="px-2 py-2 text-right text-muted tabular-nums">{row.quizzes}</td>
      <td className="px-2 py-2 text-right text-muted tabular-nums">{row.plates}</td>
      <td className="py-2 pl-2 text-right text-xs whitespace-nowrap text-muted">
        {formatDateTime(row.lastAt)}
      </td>
    </tr>
  );
}

function AuditBody({ report }: { report: AccessAuditReport }) {
  const { flagged, top, thresholds } = report;
  const hasFlagged = flagged.length > 0;
  return (
    <div className={`${card} space-y-4 p-4 sm:p-5`}>
      <p
        className={`flex items-center gap-2 rounded-lg px-3 py-2 text-sm ${
          hasFlagged ? 'bg-danger/10 font-medium text-danger' : 'bg-surface-2 text-muted'
        }`}
      >
        {hasFlagged ? (
          <AlertTriangle className="size-4 shrink-0" aria-hidden="true" />
        ) : (
          <ShieldCheck className="size-4 shrink-0 text-brand" aria-hidden="true" />
        )}
        <span>
          {hasFlagged
            ? s.flaggedAlert(flagged.length, thresholds.daily, thresholds.weekly)
            : s.allClear(thresholds.daily, thresholds.weekly)}
        </span>
      </p>
      {top.length === 0 ? (
        <p className="text-sm text-muted">{s.empty}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="text-xs font-medium text-muted">
                <th className="pb-2 pr-3">{s.columns.email}</th>
                <th className="px-2 pb-2 text-right">{s.columns.today}</th>
                <th className="px-2 pb-2 text-right">{s.columns.last7d}</th>
                <th className="px-2 pb-2 text-right">{s.columns.notes}</th>
                <th className="px-2 pb-2 text-right">{s.columns.decks}</th>
                <th className="px-2 pb-2 text-right">{s.columns.cards}</th>
                <th className="px-2 pb-2 text-right">{s.columns.quizzes}</th>
                <th className="px-2 pb-2 text-right">{s.columns.plates}</th>
                <th className="pb-2 pl-2 text-right">{s.columns.lastAt}</th>
              </tr>
            </thead>
            <tbody>
              {top.map((row) => (
                <AuditRow key={row.userId} row={row} />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export function AccessAuditGroup() {
  const id = useId();
  const audit = useAccessAudit();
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
            void audit.refetch();
          }}
          disabled={audit.isFetching}
        >
          <RefreshCw
            className={`size-3.5 ${audit.isFetching ? 'motion-safe:animate-spin' : ''}`}
            aria-hidden="true"
          />
          {s.refresh}
        </button>
      </div>
      {audit.isError ? (
        <ErrorWithRetry error={audit.error} onRetry={() => void audit.refetch()} />
      ) : audit.data ? (
        <AuditBody report={audit.data} />
      ) : (
        <p className="text-sm text-muted">{s.loading}</p>
      )}
    </section>
  );
}
