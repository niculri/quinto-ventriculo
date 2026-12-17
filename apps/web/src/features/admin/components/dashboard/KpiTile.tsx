// A key figure of the dashboard: its name, the figure, how it changed against the period before (green up, red down,
// or the other way round when less is better) and the shape of its last days.
import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react';
import { Skeleton } from '../../../../shared/ui/Loading';
import { card } from '../../../../shared/ui/styles';
import type { KpiFigures as Kpi } from '../../model/dashboard';
import { Sparkline } from './Sparkline';

const PERCENT = new Intl.NumberFormat('es-CL', {
  maximumFractionDigits: 0,
  signDisplay: 'exceptZero',
});

/** Two lines on a phone (the change, then against what) and one from `sm`, always that tall. */
const CHANGE =
  'flex h-9 flex-col justify-start text-xs sm:h-4 sm:flex-row sm:items-center sm:gap-x-1';

function Change({ kpi }: { kpi: Kpi }) {
  if (kpi.change === null) {
    return (
      <span className={CHANGE}>
        <span className="truncate text-muted">{kpi.against}</span>
      </span>
    );
  }
  const flat = Math.round(kpi.change) === 0;
  const good = flat ? null : kpi.change > 0 !== Boolean(kpi.lowerIsBetter);
  const Icon = flat ? Minus : kpi.change > 0 ? ArrowUpRight : ArrowDownRight;
  const tone = good === null ? 'text-muted' : good ? 'text-ok' : 'text-danger';
  return (
    <span className={CHANGE}>
      <span
        className={`inline-flex items-center gap-0.5 font-semibold whitespace-nowrap tabular-nums ${tone}`}
      >
        <Icon className="size-3.5" aria-hidden="true" />
        {PERCENT.format(kpi.change)} %
      </span>
      <span className="truncate text-muted">{kpi.against}</span>
    </span>
  );
}

/** `kpi` null while the figures come: its name, and skeletons as tall as what replaces them. */
export function KpiTile({ label, kpi }: { label: string; kpi: Kpi | null }) {
  return (
    <div className={`${card} flex min-w-0 flex-col gap-1 px-4 pt-3 pb-2`}>
      <p className="line-clamp-2 h-8 text-xs font-medium text-muted sm:line-clamp-1 sm:h-4">
        {label}
      </p>
      {kpi ? (
        <>
          <p className="h-8 text-2xl font-semibold tracking-tight text-ink tabular-nums">
            {kpi.value}
          </p>
          <Change kpi={kpi} />
        </>
      ) : (
        <>
          <Skeleton className="h-8 w-16" />
          <Skeleton className="h-9 w-3/4 sm:h-4" />
        </>
      )}
      <div className="mt-1">
        <Sparkline
          values={kpi?.trend ?? []}
          color={kpi?.lowerIsBetter ? 'var(--danger)' : 'var(--brand)'}
        />
      </div>
    </div>
  );
}
