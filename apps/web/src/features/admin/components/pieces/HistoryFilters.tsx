// The filters of «Historial»: the kind of piece, its name, its course and since when.
import { PIECE_KINDS } from '@qv/schema/http';
import type { PieceHistoryQuery, PieceKind } from '@qv/schema/http';
import { Select } from '../../../../shared/ui/Select';
import { chip } from '../../../../shared/ui/styles';
import { usePlaceNames } from '../../hooks/usePieces';
import { santiagoToday } from '../../model/releases';
import { piecesStrings } from '../../model/strings/pieces.strings';
import { historyListStrings } from './strings/HistoryList.strings';

const s = historyListStrings;
const DAYS = { all: null, today: 0, week: 6, month: 29 } as const;
type Since = keyof typeof DAYS;

interface Filters {
  kind: PieceKind | null;
  course: string;
  since: Since;
  q: string;
}
export const NO_FILTERS: Filters = { kind: null, course: '', since: 'all', q: '' };

export function queryOf({ kind, course, since, q }: Filters): PieceHistoryQuery {
  const days = DAYS[since];
  const from = new Date(`${santiagoToday()}T12:00:00Z`);
  from.setUTCDate(from.getUTCDate() - (days ?? 0));
  return {
    ...(kind ? { kind } : {}),
    ...(course ? { course } : {}),
    ...(days === null ? {} : { from: from.toISOString().slice(0, 10) }),
    ...(q ? { q } : {}),
  };
}

export function HistoryFilters({
  filters,
  onChange,
}: {
  filters: Filters;
  onChange: (filters: Filters) => void;
}) {
  const { courses } = usePlaceNames();
  return (
    <div className="mt-5 space-y-3">
      <div role="group" aria-label={s.kinds} className="flex flex-wrap gap-2">
        {[null, ...PIECE_KINDS].map((kind) => (
          <button
            key={kind}
            type="button"
            aria-pressed={filters.kind === kind}
            className={`${chip.base} ${filters.kind === kind ? chip.on : chip.off}`}
            onClick={() => onChange({ ...filters, kind })}
          >
            {kind ? piecesStrings.kinds[kind] : s.everything}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap gap-2.5">
        <input
          type="search"
          aria-label={s.search}
          placeholder={s.search}
          maxLength={100}
          value={filters.q}
          onChange={(e) => onChange({ ...filters, q: e.target.value })}
          className="min-w-0 flex-[1_1_15rem] rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink outline-none focus-visible:border-brand"
        />
        <Select
          label={s.course}
          value={filters.course}
          options={[
            { value: '', label: s.allCourses },
            ...courses.map((c) => ({ value: c.id, label: c.name })),
          ]}
          onChange={(course) => onChange({ ...filters, course })}
          className="w-60 max-w-full"
        />
        <Select
          label={s.date}
          value={filters.since}
          options={(Object.keys(DAYS) as Since[]).map((d) => ({ value: d, label: s.dates[d] }))}
          onChange={(since) => onChange({ ...filters, since })}
          className="w-44 max-w-full"
        />
      </div>
    </div>
  );
}
