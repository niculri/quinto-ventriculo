// The heatmap's year as a grid of weeks: months on top, weekdays on the side, a day's box when one is open, and the
// error over it with «Reintentar».

import type { HeatmapData } from '@qv/study';
import { SHORT_MONTHS, cellValue } from '@qv/study';
import { heatmapGridStrings as s } from './strings/HeatmapGrid.strings';
import { sharedStrings } from '../../../shared/strings/shared.strings';
import { button } from '../../../shared/ui/styles';
import { useHeatmapGrid } from '../hooks/useHeatmapGrid';
import type { GridData } from '../hooks/useHeatmapGrid';
import type { HeatmapGroups } from '../model/groups';
import { CELL, GAP, GRID_WIDTH, columnLeft } from '../model/layout';
import { LEGEND_LEVELS, legendShade } from '../model/shade';
import { DayBox } from './DayBox';
import { WeekRows } from './WeekRows';

export function HeatmapGrid({
  data,
  groups,
  error,
  onRetry,
  ...at
}: GridData & {
  data: HeatmapData | undefined;
  groups: HeatmapGroups;
  error: boolean;
  onRetry: () => void;
}) {
  const {
    grid,
    scrollerRef,
    tableRef,
    open,
    setOpen,
    valueOf,
    current,
    onKeyDown,
    onScroll,
    onClick,
    onHover,
    onFocus,
    onClose,
  } = useHeatmapGrid(at);
  const { year, today, ready, studied, due, scale } = at;
  return (
    <div className="relative mt-3">
      <div
        ref={scrollerRef}
        className="overflow-x-auto overscroll-x-contain pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        onScroll={onScroll}
      >
        <div style={{ width: GRID_WIDTH }} className="relative">
          <MonthNames months={grid.months} />
          <table
            ref={tableRef}
            role="grid"
            aria-label={s.grid(year)}
            aria-busy={!ready}
            onKeyDown={onKeyDown}
            onMouseLeave={() => setOpen((o) => (o?.pinned ? o : null))}
            className="table-fixed border-separate"
            style={{ borderSpacing: GAP, width: GRID_WIDTH }}
          >
            <WeekRows
              grid={grid}
              today={today}
              ready={ready}
              current={current}
              valueOf={valueOf}
              onClick={onClick}
              onHover={onHover}
              onFocus={onFocus}
            />
          </table>
        </div>
      </div>
      <Legend />
      {error ? (
        <div className="absolute inset-0 flex items-center justify-center gap-3 rounded-lg bg-surface/85 text-sm">
          <span className="text-muted">{s.loadFailed}</span>
          <button type="button" onClick={onRetry} className={`${button.base} ${button.secondary}`}>
            {sharedStrings.loadError.retry}
          </button>
        </div>
      ) : null}
      {open && data && today !== null ? (
        <DayBox
          open={open}
          today={today}
          cell={cellValue(open.day, today, studied, due, scale)}
          data={data}
          groups={groups}
          onClose={onClose}
          onOutside={() => setOpen(null)}
        />
      ) : null}
    </div>
  );
}

function MonthNames({ months }: { months: readonly { month: number; column: number }[] }) {
  return (
    <div className="relative h-4 text-xs leading-4 text-muted" aria-hidden="true">
      {months.map(({ month, column }) => (
        <span
          key={month}
          data-month-left={columnLeft(column)}
          className="absolute top-0"
          style={{ left: columnLeft(column) }}
        >
          {SHORT_MONTHS[month]}
        </span>
      ))}
    </div>
  );
}

/** How to read the turquoise: from few answers on a day to many (the cells say their number to a screen reader). */
function Legend() {
  return (
    <div
      className="mt-2 flex h-4 items-center justify-end gap-1 text-xs leading-4 text-muted"
      aria-hidden="true"
    >
      <span className="mr-1">{s.less}</span>
      {LEGEND_LEVELS.map((level) => (
        <span
          key={level}
          className="rounded-xs"
          style={{ width: CELL, height: CELL, background: legendShade(level) }}
        />
      ))}
      <span className="ml-1">{s.more}</span>
    </div>
  );
}
