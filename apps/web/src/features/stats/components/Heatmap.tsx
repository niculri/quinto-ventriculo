// The study heatmap of the home and course pages: a calendar year of days (cards and tests), its four figures and a
// day's box.

import { useId, useState } from 'react';
import type { Catalog } from '@qv/schema';
import { card, tapArea } from '../../../shared/ui/styles';
import { useHeatmap } from '../hooks/useHeatmap';
import { heatmapGroups } from '../model/groups';
import type { GroupBy } from '../model/groups';
import { heatmapStrings as s } from './strings/Heatmap.strings';
import { Figures } from './Figures';
import { HeatmapGrid } from './HeatmapGrid';
import { HeatmapLine } from './HeatmapLine';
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
    return (
      <HeatmapLine
        headingId={headingId}
        stats={ready ? stats : null}
        className={className}
        onOpen={() => setOpen(true)}
      />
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
              className={`text-sm font-medium text-brand hover:underline ${tapArea}`}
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
