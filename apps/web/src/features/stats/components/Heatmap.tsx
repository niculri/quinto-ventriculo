// The study heatmap of the home and course pages: a calendar year of days (cards and tests), its four figures and a
// day's box.

import { useId, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import type { Catalog } from '@qv/schema';
import { card } from '../../../shared/ui/styles';
import { useHeatmap } from '../hooks/useHeatmap';
import { heatmapGroups } from '../model/groups';
import type { GroupBy } from '../model/groups';
import { heatmapStrings as s } from './strings/Heatmap.strings';
import { Figures } from './Figures';
import { figureItems } from '../model/figures';
import { HeatmapGrid } from './HeatmapGrid';
import { YearNav } from './YearNav';

interface HeatmapProps {
  scope: string;
  deckIds: string[] | null;
  /** The tests counted; null, every test. */
  quizIds: string[] | null;
  catalog: Catalog;
  groupBy: GroupBy;
  courseId?: string;
  className?: string;
  /** One line (the current streak and the days studied) that opens the map: a course's page. */
  compact?: boolean;
}

export function Heatmap({
  scope,
  deckIds,
  quizIds,
  catalog,
  groupBy,
  courseId,
  className = '',
  compact = false,
}: HeatmapProps) {
  const headingId = useId();
  const [open, setOpen] = useState(!compact);
  const {
    query,
    today,
    data,
    ready,
    studied,
    due,
    stats,
    split,
    range,
    thisYear,
    year,
    setChosen,
  } = useHeatmap(scope, deckIds, quizIds);
  const groups = heatmapGroups(catalog, groupBy, courseId);

  if (!open) {
    const [, studiedDays, , current] = figureItems(ready ? stats : null);
    return (
      <section
        className={`${card} flex h-14 items-center gap-3 px-4 sm:px-5 ${className}`}
        aria-labelledby={headingId}
      >
        <h2 id={headingId} className="flex-none font-serif text-base font-semibold">
          {s.title}
        </h2>
        <p className="min-w-0 flex-1 truncate text-sm text-muted tabular-nums">
          {ready && stats?.activeDays
            ? `${current![0]}: ${current![1]} · ${studiedDays![0]}: ${studiedDays![1]}`
            : null}
        </p>
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-expanded={false}
          className="inline-flex flex-none items-center gap-1 text-sm font-medium text-brand hover:underline"
        >
          {s.show}
          <ChevronDown className="size-4" aria-hidden="true" />
        </button>
      </section>
    );
  }

  return (
    <section className={`${card} p-4 sm:p-6 ${className}`} aria-labelledby={headingId}>
      {/* One line of a fixed height: a web font arriving late cannot wrap the title and move the grid. */}
      <div className="flex h-9 items-center justify-between gap-2">
        <h2 id={headingId} className="min-w-0 truncate font-serif text-xl font-semibold">
          {s.title}
        </h2>
        <span className="flex flex-none items-center gap-3">
          <YearNav year={year} thisYear={thisYear} range={range} onChoose={setChosen} />
          {compact ? (
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-expanded
              className="text-sm font-medium text-brand hover:underline"
            >
              {s.hide}
            </button>
          ) : null}
        </span>
      </div>
      <HeatmapGrid
        key={year}
        year={year}
        today={today}
        ready={ready}
        studied={studied}
        due={due}
        scale={stats?.scale ?? 20}
        data={data}
        groups={groups}
        error={query.isError && !data}
        onRetry={() => void query.refetch()}
      />
      <Figures stats={ready ? stats : null} split={ready ? split : null} />
    </section>
  );
}
