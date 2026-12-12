// A gymkana's regions and sources, each with its switch and how many stations it adds with the rest as chosen: the
// writing mode filters its round with them, and the Anki mode its new cards.
import type { ReactNode } from 'react';
import type { StationFilter } from '@qv/gymkana';
import { FilterList } from '../../../shared/ui/FilterList';
import { countBy, countWithin } from '../model/stations';
import type { GymkanaStations } from '../model/stations';
import { placeFiltersStrings as s } from './strings/PlaceFilters.strings';

export function PlaceFilters({
  data: { stations, places },
  filter,
  onChange,
  countLabel = s.stations,
  keepOne = false,
  disabled = false,
  first = 'mt-6',
}: {
  data: GymkanaStations;
  filter: StationFilter;
  onChange: (f: Partial<Pick<StationFilter, 'regions' | 'sources'>>) => void;
  countLabel?: (count: number, total: number) => string;
  keepOne?: boolean;
  disabled?: boolean;
  /** The first list's top margin. */
  first?: string;
}): ReactNode {
  const regions = countBy(stations, 'region');
  const sources = countBy(stations, 'source');
  const inRegions = countWithin(stations, 'region', filter);
  const inSources = countWithin(stations, 'source', filter);
  const showRegions = places.regions.length > 0;
  return (
    <>
      {showRegions ? (
        <FilterList
          title={s.regions}
          options={places.regions.map((r) => ({
            value: r.tag,
            label: r.label,
            name: r.label,
            count: inRegions.get(r.tag) ?? 0,
            total: regions.get(r.tag) ?? 0,
          }))}
          chosen={filter.regions}
          countLabel={countLabel}
          keepOne={keepOne}
          disabled={disabled}
          className={first}
          onChange={(next) => onChange({ regions: next })}
        />
      ) : null}
      {places.sources.length > 1 ? (
        <FilterList
          title={s.sources}
          options={places.sources.map((x) => ({
            value: x.label,
            label: x.label,
            name: x.label,
            count: inSources.get(x.label) ?? 0,
            total: sources.get(x.label) ?? 0,
          }))}
          chosen={filter.sources}
          countLabel={countLabel}
          keepOne={keepOne}
          disabled={disabled}
          className={showRegions ? 'mt-6' : first}
          onChange={(next) => onChange({ sources: next })}
        />
      ) : null}
    </>
  );
}
