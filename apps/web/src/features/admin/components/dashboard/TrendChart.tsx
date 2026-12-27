// A chart of several figures over time, as lines, stacked columns or both, with its axis, a legend and the figures of the
// point under the pointer, the finger or the keyboard. Past `minStep` px per point it scrolls sideways.
import { useChartPoint } from '../../hooks/useChartPoint';
import { NUMBER } from '../../model/usage';
import { axisTicks } from '../../model/usageChart';

export interface Series {
  key: string;
  label: string;
  color: string;
  /** Null where there is no figure: a line breaks there. */
  values: readonly (number | null)[];
  /** In a `combo` chart, `bar` draws it as columns; the rest go as lines over them. */
  mark?: 'bar' | 'line';
}

type Format = (value: number) => string;
const plain: Format = (v) => NUMBER.format(v);

const HEIGHT = 200;
const W = 1000;

type Kind = 'line' | 'bars' | 'combo';

/** The series drawn as stacked columns: all with `bars`, those marked `bar` in a combo, none with `line`. */
const asBars = (s: Series, kind: Kind) => kind === 'bars' || (kind === 'combo' && s.mark === 'bar');

function Legend({ series, kind }: { series: readonly Series[]; kind: Kind }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
      {series.map((s) => (
        <li key={s.key} className="flex items-center gap-1.5">
          <span
            aria-hidden="true"
            className={
              kind === 'combo' && !asBars(s, kind)
                ? 'h-0.5 w-3 rounded-full'
                : 'size-2.5 rounded-sm'
            }
            style={{ background: s.color }}
          />
          {s.label}
        </li>
      ))}
    </ul>
  );
}

/** A series without a figure there says so; one that ended before has 0. */
const tipFigure = (v: number | null | undefined, format: Format) =>
  v === null ? '—' : format(v ?? 0);

function Tip({
  at,
  left,
  when,
  series,
  format,
}: {
  at: number;
  /** Where the point sits, in percent of the width. */
  left: number;
  when: string;
  series: readonly Series[];
  format: Format;
}) {
  const side =
    left > 60
      ? { right: `calc(${String(100 - left)}% + 10px)` }
      : { left: `calc(${String(left)}% + 10px)` };
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute top-0 z-10 min-w-36 rounded-lg border border-border bg-surface px-3 py-2 text-xs shadow-float"
      style={side}
    >
      <p className="font-medium text-ink first-letter:uppercase">{when}</p>
      {series.map((s) => (
        <p key={s.key} className="mt-0.5 flex items-center justify-between gap-3 tabular-nums">
          <span className="flex items-center gap-1.5 text-muted">
            <span className="size-2 rounded-sm" style={{ background: s.color }} />
            {s.label}
          </span>
          <span className="font-semibold text-ink">{tipFigure(s.values[at], format)}</span>
        </p>
      ))}
    </div>
  );
}

/** The points of each stretch without a gap; one alone twice, so that it is drawn as a dot. */
function stretches(values: readonly (number | null)[]): [number, number][][] {
  const all: [number, number][][] = [];
  let open: [number, number][] | null = null;
  values.forEach((v, i) => {
    if (v === null) {
      open = null;
      return;
    }
    if (!open) all.push((open = []));
    open.push([i, v]);
  });
  return all.map((points) => (points.length > 1 ? points : [points[0]!, points[0]!]));
}

function Lines({
  series,
  x,
  y,
}: {
  series: readonly Series[];
  x: (i: number) => number;
  y: (v: number) => number;
}) {
  return series.flatMap((s) =>
    stretches(s.values).map((points) => (
      <polyline
        key={`${s.key}-${String(points[0]![0])}`}
        points={points.map(([i, v]) => `${String(x(i))},${String(y(v))}`).join(' ')}
        fill="none"
        stroke={s.color}
        strokeWidth="2"
        strokeLinejoin="round"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
    )),
  );
}

function Marks({
  series,
  kind,
  top,
  n,
}: {
  series: readonly Series[];
  kind: Kind;
  top: number;
  n: number;
}) {
  const y = (v: number) => HEIGHT - (v / top) * HEIGHT;
  const band = W / n;
  const bars = series.filter((s) => asBars(s, kind));
  const lines = series.filter((s) => !asBars(s, kind));
  const x =
    kind === 'line'
      ? (i: number) => (n > 1 ? (i * W) / (n - 1) : W / 2)
      : (i: number) => (i + 0.5) * band;
  const below = (k: number, i: number) =>
    bars.slice(0, k).reduce((t, s) => t + (s.values[i] ?? 0), 0);
  return (
    <>
      {Array.from({ length: n }, (_, i) =>
        bars.map((s, k) => {
          const v = s.values[i] ?? 0;
          return (
            <rect
              key={`${s.key}-${String(i)}`}
              x={i * band + band * 0.15}
              width={band * 0.7}
              y={y(below(k, i) + v)}
              height={(v / top) * HEIGHT}
              fill={s.color}
              opacity={kind === 'combo' ? 0.85 : 1}
            />
          );
        }),
      )}
      <Lines series={lines} x={x} y={y} />
    </>
  );
}

function YAxis({ ticks, format }: { ticks: readonly number[]; format: Format }) {
  const top = ticks.at(-1)!;
  return (
    <div
      aria-hidden="true"
      className="relative text-right text-xs text-muted tabular-nums"
      style={{ height: HEIGHT }}
    >
      <span className="invisible block h-0 overflow-hidden">{format(top)}</span>
      {ticks.map((t) => (
        <span
          key={t}
          className="absolute right-0 translate-y-1/2 leading-none"
          style={{ bottom: `${String((100 * t) / top)}%` }}
        >
          {format(t)}
        </span>
      ))}
    </div>
  );
}

function GridLines({ ticks }: { ticks: readonly number[] }) {
  const top = ticks.at(-1)!;
  return ticks.map((t) => (
    <div
      key={t}
      aria-hidden="true"
      className={`absolute inset-x-0 border-t ${t === 0 ? 'border-border-strong' : 'border-border'}`}
      style={{ bottom: `${String((100 * t) / top)}%` }}
    />
  ));
}

/** A label at an edge of the chart stays inside it. */
const edge = (x: number) => (x < 8 ? '' : x > 92 ? '-translate-x-full' : '-translate-x-1/2');

function XAxis({
  axisLabels,
  tickEvery,
  xOf,
}: {
  axisLabels: readonly string[];
  tickEvery: number;
  xOf: (i: number) => number;
}) {
  const n = axisLabels.length;
  return (
    <div aria-hidden="true" className="relative mt-1.5 h-4 text-xs text-muted">
      {axisLabels.map((name, i) =>
        (n - 1 - i) % tickEvery === 0 ? (
          <span
            key={`${name}-${String(i)}`}
            className={`absolute whitespace-nowrap ${edge(xOf(i))}`}
            style={{ left: `${String(xOf(i))}%` }}
          >
            {name}
          </span>
        ) : null,
      )}
    </div>
  );
}

export function TrendChart({
  label,
  labels,
  series,
  kind = 'line',
  minStep = 10,
  tickEvery,
  axisLabels,
  format = plain,
}: {
  label: string;
  /** The name of each point (a day, a week), as long as the tip shows it. */
  labels: readonly string[];
  series: readonly Series[];
  kind?: Kind;
  minStep?: number;
  /** Every how many points, counted from the last, the bottom axis writes its short label. */
  tickEvery: number;
  axisLabels: readonly string[];
  /** How the axis and the tip write a figure, with its unit. */
  format?: Format;
}) {
  const n = labels.length;
  const totals = Array.from({ length: n }, (_, i) =>
    Math.max(
      series.filter((s) => asBars(s, kind)).reduce((t, s) => t + (s.values[i] ?? 0), 0),
      ...series.map((s) => s.values[i] ?? 0),
    ),
  );
  const ticks = axisTicks(Math.max(0, ...totals));
  const top = ticks.at(-1)!;
  const { at, pick, onKeyDown, clear, leave, xOf } = useChartPoint(n, kind !== 'line');
  return (
    <div className="flex flex-col gap-3">
      <Legend series={series} kind={kind} />
      <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-2">
        <YAxis ticks={ticks} format={format} />
        <div className="relative overflow-x-auto pb-1 [scrollbar-width:thin]">
          <div className="relative" style={{ minWidth: n * minStep }}>
            <div
              role="img"
              tabIndex={0}
              aria-label={label}
              onPointerMove={pick}
              onPointerDown={pick}
              onPointerLeave={leave}
              onKeyDown={onKeyDown}
              onBlur={clear}
              className="relative rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
              style={{ height: HEIGHT }}
            >
              <GridLines ticks={ticks} />
              <svg
                viewBox={`0 0 ${String(W)} ${String(HEIGHT)}`}
                preserveAspectRatio="none"
                aria-hidden="true"
                className="absolute inset-0 size-full overflow-visible"
              >
                <Marks series={series} kind={kind} top={top} n={n} />
              </svg>
              {at !== null ? (
                <>
                  <div
                    aria-hidden="true"
                    className="absolute inset-y-0 w-px bg-border-strong"
                    style={{ left: `${String(xOf(at))}%` }}
                  />
                  <Tip at={at} left={xOf(at)} when={labels[at]!} series={series} format={format} />
                </>
              ) : null}
            </div>
            <XAxis axisLabels={axisLabels} tickEvery={tickEvery} xOf={xOf} />
          </div>
        </div>
      </div>
    </div>
  );
}
