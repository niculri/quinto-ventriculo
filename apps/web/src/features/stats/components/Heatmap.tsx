// The study heatmap of the home and course pages: a calendar year of days (cards and tests), its four figures and a
// day's box.

import { useId } from 'react';
import type { Catalog } from '@qv/schema';
import { card } from '../../../shared/ui/styles';
import { useHeatmap } from '../hooks/useHeatmap';
import { heatmapGroups } from '../model/groups';
import type { GroupBy } from '../model/groups';
import { heatmapStrings as s } from './strings/Heatmap.strings';
import { Figures } from './Figures';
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
}

export function Heatmap({
  scope,
  deckIds,
  quizIds,
  catalog,
  groupBy,
  courseId,
  className = '',
}: HeatmapProps) {
  const headingId = useId();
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

  return (
    <section className={`${card} @container p-4 sm:p-6 ${className}`} aria-labelledby={headingId}>
      {/* One line of a fixed height: a web font arriving late cannot wrap the title and move the grid. With room, the
        figures go next to the calendar, as tiles that fill the side. */}
      <div className="flex h-9 items-center justify-between gap-2">
        <h2 id={headingId} className="min-w-0 truncate font-serif text-xl font-semibold">
          {s.title}
        </h2>
        <YearNav year={year} thisYear={thisYear} range={range} onChoose={setChosen} />
      </div>
      <div className="@[70rem]:flex @[70rem]:items-stretch @[70rem]:gap-8">
        <div className="min-w-0 @[70rem]:flex-none">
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
        </div>
        <div className="@[70rem]:flex @[70rem]:min-w-0 @[70rem]:flex-1 @[70rem]:flex-col @[70rem]:border-l @[70rem]:border-border @[70rem]:pl-8">
          <Figures stats={ready ? stats : null} split={ready ? split : null} />
        </div>
      </div>
    </section>
  );
}
