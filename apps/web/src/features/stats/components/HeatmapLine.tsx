// The study heatmap folded into one line (the current streak and the days studied), with what opens it.
import { ChevronDown } from 'lucide-react';
import type { HeatmapStats } from '@qv/study';
import { card, tapArea } from '../../../shared/ui/styles';
import { figureItems } from '../model/figures';
import { heatmapStrings as s } from './strings/Heatmap.strings';

export function HeatmapLine({
  headingId,
  stats,
  className,
  onOpen,
}: {
  headingId: string;
  stats: HeatmapStats | null;
  className: string;
  onOpen: () => void;
}) {
  const [, studied, , current] = figureItems(stats);
  return (
    <section
      className={`${card} flex h-14 items-center gap-3 px-4 sm:px-5 ${className}`}
      aria-labelledby={headingId}
    >
      <h2 id={headingId} className="flex-none font-serif text-base font-semibold">
        {s.title}
      </h2>
      <p className="min-w-0 flex-1 truncate text-sm text-muted tabular-nums">
        {stats?.activeDays && current && studied ? s.line(current, studied) : null}
      </p>
      <button
        type="button"
        onClick={onOpen}
        aria-expanded={false}
        className={`inline-flex flex-none items-center gap-1 text-sm font-medium text-brand hover:underline ${tapArea}`}
      >
        {s.show}
        <ChevronDown className="size-4" aria-hidden="true" />
      </button>
    </section>
  );
}
