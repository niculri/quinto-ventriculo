// A ranked list of the dashboard: each row's name (a link when it has a page), its figure, a bar as long as its share
// of the first, and a second figure in grey.
import { Link } from 'react-router';
import { NUMBER } from '../../model/usage';

export interface Ranked {
  key: string;
  name: string;
  /** Where it lives, in grey under its name. */
  where?: string | undefined;
  to?: string | undefined;
  value: number;
  /** Beside the figure, in grey: «12 alumnos». */
  detail?: string | undefined;
}

export function RankList({
  label,
  rows,
  empty,
  limit = 8,
  keepOrder = false,
}: {
  label: string;
  rows: readonly Ranked[];
  empty: string;
  limit?: number;
  /** In the order given, not from the largest. */
  keepOrder?: boolean;
}) {
  const shown = (keepOrder ? [...rows] : [...rows].sort((a, b) => b.value - a.value)).slice(
    0,
    limit,
  );
  const top = Math.max(1, ...shown.map((r) => r.value));
  if (!shown.length) return <p className="text-sm text-muted">{empty}</p>;
  return (
    <ol aria-label={label} className="flex flex-col gap-2.5">
      {shown.map((r) => (
        <li key={r.key} className="min-w-0">
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="min-w-0 truncate">
              {r.to ? (
                <Link to={r.to} className="text-ink hover:text-brand hover:underline">
                  {r.name}
                </Link>
              ) : (
                <span className="text-ink">{r.name}</span>
              )}
              {r.where ? <span className="ml-1.5 text-xs text-muted">{r.where}</span> : null}
            </span>
            <span className="shrink-0 tabular-nums">
              <span className="font-semibold text-ink">{NUMBER.format(r.value)}</span>
              {r.detail ? <span className="ml-1.5 text-xs text-muted">{r.detail}</span> : null}
            </span>
          </div>
          <div aria-hidden="true" className="mt-1 h-1.5 rounded-full bg-surface-2">
            <div
              className="h-full rounded-full bg-brand"
              style={{ width: `${String((100 * r.value) / top)}%` }}
            />
          </div>
        </li>
      ))}
    </ol>
  );
}
