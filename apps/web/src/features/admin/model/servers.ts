// «Servidores» without React: how its figures and its steps are written, and the part of the period that has data.
import type { ServerRange, ServersReport } from '@qv/schema';

export type Line = readonly (number | null)[];

const ONE = new Intl.NumberFormat('es-CL', { maximumFractionDigits: 1 });
const WHOLE = new Intl.NumberFormat('es-CL', { maximumFractionDigits: 0 });

const NONE = '—';
const written = (write: (v: number) => string) => (v: number | null) =>
  v === null ? NONE : write(v);

export const percent = written((v) => `${ONE.format(v)} %`);
export const count = written((v) => WHOLE.format(v));
export const milliseconds = written((v) =>
  v < 1000 ? `${WHOLE.format(v)} ms` : `${ONE.format(v / 1000)} s`,
);
export const bytes = written((v) => {
  if (v < 1e6) return `${WHOLE.format(v / 1e3)} kB`;
  return v < 1e9 ? `${WHOLE.format(v / 1e6)} MB` : `${ONE.format(v / 1e9)} GB`;
});

const known = (line: Line) => line.filter((v) => v !== null);
export const lastOf = (line: Line) => known(line).at(-1) ?? null;
export const maxOf = (line: Line) => (known(line).length ? Math.max(...known(line)) : null);
export const minOf = (line: Line) => (known(line).length ? Math.min(...known(line)) : null);
export const sumOf = (line: Line) =>
  known(line).length ? known(line).reduce((a, v) => a + v, 0) : null;
export function meanOf(line: Line): number | null {
  const total = sumOf(line);
  return total === null ? null : total / known(line).length;
}

/** The share of all the requests that failed: a step with few of them weighs little. */
export function failedShare({ requests, errorRate }: NonNullable<ServersReport['site']>) {
  const total = sumOf(requests);
  if (!total) return null;
  return requests.reduce<number>((a, n, i) => a + (n ?? 0) * (errorRate[i] ?? 0), 0) / total;
}

const formatter = (options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('es-CL', { ...options, timeZone: 'America/Santiago', hourCycle: 'h23' });
const HOUR = formatter({ hour: '2-digit', minute: '2-digit' });
const DAY = formatter({ day: 'numeric', month: 'short' });
const LONG_DAY = formatter({ weekday: 'long', day: 'numeric', month: 'long' });

/** Every how many steps the axis writes one: six hours, two days or a week. */
const TICKS: Record<ServerRange, number> = { day: 12, week: 16, month: 7 };

/** From the first step where any of the lines has a figure; null when none has. */
export function chartOf(report: ServersReport, lines: Line[]) {
  const first = Math.min(
    ...lines.map((l) => l.findIndex((v) => v !== null)).map((i) => (i < 0 ? Infinity : i)),
  );
  if (first === Infinity) return null;
  const steps = report.steps.slice(first).map((t) => new Date(t));
  const byDay = report.range === 'month';
  return {
    labels: steps.map((t) =>
      byDay ? LONG_DAY.format(t) : `${LONG_DAY.format(t)}, ${HOUR.format(t)}`,
    ),
    axisLabels: steps.map((t) => (report.range === 'day' ? HOUR : DAY).format(t)),
    tickEvery: TICKS[report.range],
    cut: (line: Line) => line.slice(first),
  };
}
