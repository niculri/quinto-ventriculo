// The arrows of the curriculum, under the cards: grey, and those of the selected course's chain in the brand color;
// the knots are a dot where their lines meet.
import type { Highlight, Knot } from '../model/graph';
import { knotLit } from '../model/graph';
import type { Trace, Traces } from '../model/layout';

const HEAD = 'qv-curriculum-head';
const HEAD_LIT = 'qv-curriculum-head-lit';

/** A half of a knot's line goes with its course alone: the knot is of no area. */
const fadedLine = (t: Trace, faded: (id: string) => boolean) =>
  t.knot ? faded(t.knot.side === 'from' ? t.from : t.to) : faded(t.from) || faded(t.to);

function lineLit(t: Trace, h: Highlight, knots: ReadonlyMap<string, Knot>) {
  if (!t.knot) return h.arrow(t.from, t.to);
  const lit = knotLit(h, knots.get(t.knot.id)!);
  return t.knot.side === 'from' ? lit.from(t.from) : lit.to(t.to);
}

export function CurriculumArrows({
  width,
  height,
  traces,
  knots,
  highlight,
  faded,
}: {
  width: number;
  height: number;
  traces: Traces;
  knots: readonly Knot[];
  highlight: Highlight | null;
  /** Whether a course is faded by the area filter. */
  faded: (id: string) => boolean;
}) {
  const byId = new Map(knots.map((k) => [k.id, k]));
  const lines = traces.lines.map((t) => ({
    t,
    lit: highlight ? lineLit(t, highlight, byId) : false,
    dim: (highlight !== null && !lineLit(t, highlight, byId)) || fadedLine(t, faded),
  }));
  const litKnots = new Set(lines.filter((l) => l.lit && l.t.knot).map((l) => l.t.knot!.id));
  return (
    <svg
      aria-hidden="true"
      width={width}
      height={height}
      className="pointer-events-none absolute inset-0 overflow-visible"
    >
      <defs>
        {[HEAD, HEAD_LIT].map((id) => (
          <marker
            key={id}
            id={id}
            viewBox="0 0 10 10"
            refX="9"
            refY="5"
            markerWidth="7"
            markerHeight="7"
            orient="auto-start-reverse"
          >
            <path
              d="M0 0L10 5L0 10z"
              fill={id === HEAD ? 'var(--border-strong)' : 'var(--brand)'}
            />
          </marker>
        ))}
      </defs>
      {[...lines]
        .sort((a, b) => Number(a.lit) - Number(b.lit))
        .map(({ t, lit, dim }) => (
          <path
            key={t.key}
            d={t.d}
            fill="none"
            stroke={lit ? 'var(--brand)' : 'var(--border-strong)'}
            strokeWidth={lit ? 2 : 1.25}
            opacity={dim ? 0.15 : 1}
            markerEnd={t.knot?.side === 'from' ? undefined : `url(#${lit ? HEAD_LIT : HEAD})`}
          />
        ))}
      {traces.knots.map((k) => (
        <circle
          key={k.id}
          data-knot
          cx={k.x}
          cy={k.y}
          r={4}
          fill={litKnots.has(k.id) ? 'var(--brand)' : 'var(--border-strong)'}
          opacity={highlight && !litKnots.has(k.id) ? 0.15 : 1}
        />
      ))}
    </svg>
  );
}
