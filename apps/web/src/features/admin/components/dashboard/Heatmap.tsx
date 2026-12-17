// A grid of how much there was in each cell (a weekday and an hour): the darker, the more. It scrolls sideways when
// the window is narrow, with the row names kept in place.

export function Heatmap({
  label,
  rows,
  columns,
  values,
  describe,
  columnEvery = 3,
}: {
  label: string;
  rows: readonly string[];
  columns: readonly string[];
  values: readonly (readonly number[])[];
  /** What a cell says to a screen reader and in its tip. */
  describe: (row: number, column: number, value: number) => string;
  columnEvery?: number;
}) {
  const top = Math.max(1, ...values.flat());
  return (
    <div
      role="region"
      aria-label={label}
      tabIndex={0}
      className="relative overflow-x-auto pb-1 [scrollbar-width:thin] focus-visible:outline-2 focus-visible:outline-brand"
    >
      <table
        aria-label={label}
        className="w-full min-w-[34rem] table-fixed border-separate border-spacing-0.5 text-xs"
      >
        <thead>
          <tr>
            <th scope="col" className="sticky left-0 w-10 bg-surface" />
            {columns.map((c, j) => (
              <th key={c} scope="col" className="h-5 p-0 text-center font-normal text-muted">
                {j % columnEvery === 0 ? c : <span className="sr-only">{c}</span>}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={r}>
              <th
                scope="row"
                className="sticky left-0 bg-surface pr-2 text-left font-normal whitespace-nowrap text-muted"
              >
                {r}
              </th>
              {columns.map((c, j) => {
                const v = values[i]?.[j] ?? 0;
                const share = v / top;
                return (
                  <td
                    key={c}
                    title={describe(i, j, v)}
                    className="h-6 rounded-[3px] p-0"
                    style={{
                      background:
                        v === 0
                          ? 'var(--surface-2)'
                          : `color-mix(in srgb, var(--heat) ${String(Math.round(15 + share * 85))}%, transparent)`,
                    }}
                  >
                    <span className="sr-only">{describe(i, j, v)}</span>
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
