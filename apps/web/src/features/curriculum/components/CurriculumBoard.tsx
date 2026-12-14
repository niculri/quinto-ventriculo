// The controls over the map; at full width the map takes the height left, with the course's details beside it on
// wide screens (the site's right column is gone then).
import type { ReactNode } from 'react';
import type { Curriculum } from '@qv/schema/curriculum';
import type { useCurriculumMap } from '../hooks/useCurriculumMap';
import { CurriculumControls } from './CurriculumControls';
import type { WideControl } from './CurriculumControls';
import { CurriculumMap } from './CurriculumMap';

export const PANEL = 'rounded-xl border border-border bg-surface p-4';

export function CurriculumBoard({
  curriculum,
  m,
  panel,
  wide,
  scale,
}: {
  curriculum: Curriculum;
  m: ReturnType<typeof useCurriculumMap>;
  /** Shown beside the map at full width. */
  panel: ReactNode;
  wide: WideControl;
  scale: number;
}) {
  const map = (
    <CurriculumMap
      curriculum={curriculum}
      layout={m.layout}
      graph={m.graph}
      traces={m.traces}
      highlight={m.highlight}
      selected={m.selected}
      lookOf={m.lookOf}
      statusOf={m.statusOf}
      faded={m.faded}
      semesterHref={m.semesterHref}
      actions={{
        select: m.select,
        cycle: m.cycle,
        details: m.openDetails,
        semester: m.semester,
        year: m.year,
      }}
      fill={wide.on}
      scale={scale}
    />
  );
  return (
    <>
      <CurriculumControls
        showProgress={m.showProgress}
        onShowProgress={m.setShowProgress}
        area={m.area}
        onArea={m.setArea}
        progress={m.progress}
        wide={wide}
      />
      {/* The same box in both modes: the map is not drawn again, and keeps where it was scrolled. */}
      <div className={wide.on ? 'flex min-h-0 flex-1 gap-4' : undefined}>
        {map}
        {wide.on ? (
          <div className={`hidden w-80 shrink-0 overflow-y-auto xl:block ${PANEL}`}>{panel}</div>
        ) : null}
      </div>
    </>
  );
}
