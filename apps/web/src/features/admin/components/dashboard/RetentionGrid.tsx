// The weekly cohorts: how many students came for the first time each week and what share of them came back 1, 2, …
// weeks later, the darker the more; a week still to come stays empty.

const PERCENT = new Intl.NumberFormat('es-CL', { maximumFractionDigits: 0 });

export interface Cohort {
  key: string;
  name: string;
  students: number;
  /** How many came back k + 1 weeks later. */
  back: readonly number[];
}

export function RetentionGrid({
  label,
  cohorts,
  weeks,
  headers,
}: {
  label: string;
  cohorts: readonly Cohort[];
  weeks: number;
  headers: { cohort: string; students: string; week: (k: number) => string };
}) {
  return (
    <div
      role="region"
      aria-label={label}
      tabIndex={0}
      className="relative overflow-x-auto pb-1 [scrollbar-width:thin] focus-visible:outline-2 focus-visible:outline-brand"
    >
      <table
        aria-label={label}
        className="w-full min-w-[36rem] border-separate border-spacing-0.5 text-xs tabular-nums"
      >
        <thead>
          <tr className="text-muted">
            <th scope="col" className="sticky left-0 bg-surface pr-2 text-left font-medium">
              {headers.cohort}
            </th>
            <th scope="col" className="px-1 text-right font-medium">
              {headers.students}
            </th>
            {Array.from({ length: weeks }, (_, k) => (
              <th key={k} scope="col" className="px-1 text-center font-medium">
                {headers.week(k + 1)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {cohorts.map((c) => (
            <tr key={c.key}>
              <th
                scope="row"
                className="sticky left-0 bg-surface pr-2 text-left font-normal whitespace-nowrap text-ink"
              >
                {c.name}
              </th>
              <td className="px-1 text-right text-ink">{c.students}</td>
              {Array.from({ length: weeks }, (_, k) => {
                const back = c.back[k];
                if (back === undefined || c.students === 0) return <td key={k} />;
                const share = c.students ? back / c.students : 0;
                const dark = share >= 0.5;
                const mix = Math.round(dark ? 75 + share * 20 : 8 + share * 50);
                return (
                  <td
                    key={k}
                    className="h-7 rounded-[3px] text-center"
                    style={{
                      background: `color-mix(in srgb, var(--brand) ${String(mix)}%, transparent)`,
                      color: dark ? 'var(--on-brand)' : 'var(--ink)',
                    }}
                  >
                    {PERCENT.format(share * 100)} %
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
