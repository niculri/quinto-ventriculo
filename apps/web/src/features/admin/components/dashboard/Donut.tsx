// A ring of the parts of a whole (the devices), with the share of each beside it.
import { NUMBER } from '../../model/usage';

export interface Slice {
  key: string;
  label: string;
  value: number;
  color: string;
}

const PERCENT = new Intl.NumberFormat('es-CL', { maximumFractionDigits: 0 });
const R = 15.915;

export function Donut({
  label,
  slices,
  center,
}: {
  label: string;
  slices: readonly Slice[];
  center: string;
}) {
  const total = slices.reduce((t, s) => t + s.value, 0);
  const shares = slices.map((s) => (total ? (100 * s.value) / total : 0));
  const starts = shares.map((_, i) => shares.slice(0, i).reduce((t, v) => t + v, 0));
  return (
    <div className="flex flex-wrap items-center gap-5">
      <div className="relative size-32 shrink-0">
        <svg viewBox="0 0 42 42" role="img" aria-label={label} className="size-full -rotate-90">
          <circle cx="21" cy="21" r={R} fill="none" stroke="var(--surface-2)" strokeWidth="6" />
          {slices.map((s, i) => (
            <circle
              key={s.key}
              cx="21"
              cy="21"
              r={R}
              fill="none"
              stroke={s.color}
              strokeWidth="6"
              strokeDasharray={`${String(shares[i]!)} ${String(100 - shares[i]!)}`}
              strokeDashoffset={-starts[i]!}
            />
          ))}
        </svg>
        <p className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="text-lg font-semibold text-ink tabular-nums">
            {NUMBER.format(total)}
          </span>
          <span className="text-[11px] text-muted">{center}</span>
        </p>
      </div>
      <ul className="flex min-w-52 flex-1 flex-col gap-2 text-sm">
        {slices.map((s) => (
          <li key={s.key} className="flex items-center justify-between gap-3">
            <span className="flex items-center gap-2 text-ink">
              <span
                aria-hidden="true"
                className="size-2.5 rounded-sm"
                style={{ background: s.color }}
              />
              {s.label}
            </span>
            <span className="tabular-nums">
              <span className="font-semibold text-ink">
                {total ? PERCENT.format((100 * s.value) / total) : 0} %
              </span>
              <span className="ml-1.5 text-xs text-muted">{NUMBER.format(s.value)}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
