// Filters, search, sorting, compact mode, and select-all controls for the reports triage inbox.
import { Search, X } from 'lucide-react';
import type { ReportCategory, ReportKind } from '@qv/schema';
import { Select } from '../../../../shared/ui/Select';
import { Switch } from '../../../../shared/ui/Switch';
import { button, chip } from '../../../../shared/ui/styles';
import { CATEGORY_LABELS } from '../../../reports/model/labels';
import type { ReportFilter, ReportSort } from '../../model/reports';
import { reportFiltersBarStrings as s } from './strings/ReportFiltersBar.strings';

const KINDS: readonly ReportKind[] = ['card', 'note', 'quiz_question'];
const CATEGORIES: readonly ReportCategory[] = [
  'fact',
  'answer_key',
  'text',
  'image',
  'technical',
  'other',
];
const SORTS: readonly ReportSort[] = ['newest', 'most_reported', 'oldest'];

interface ReportFiltersBarProps {
  total: number;
  shown: number;
  counts: Record<ReportKind, number>;
  filter: ReportFilter;
  onFilter: (next: ReportFilter) => void;
  compact: boolean;
  onCompact: (compact: boolean) => void;
  selectable: boolean;
  allSelected: boolean;
  someSelected: boolean;
  onToggleAll: () => void;
}

export function ReportFiltersBar({
  total,
  shown,
  counts,
  filter,
  onFilter,
  compact,
  onCompact,
  selectable,
  allSelected,
  someSelected,
  onToggleAll,
}: ReportFiltersBarProps) {
  const hasFilters =
    filter.kind !== 'all' || filter.category !== 'all' || filter.query.trim().length > 0;
  return (
    <div className="mt-3 space-y-2.5 rounded-xl border border-border bg-surface p-3 shadow-soft sm:p-3.5">
      <KindChips
        total={total}
        counts={counts}
        kind={filter.kind}
        onKind={(kind) => onFilter({ ...filter, kind })}
      />
      <SearchAndSelects filter={filter} onFilter={onFilter} />
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-2.5 text-xs text-muted">
        <div className="flex flex-wrap items-center gap-3">
          {selectable && shown > 0 ? (
            <label className="flex cursor-pointer items-center gap-2 font-medium text-ink">
              <input
                type="checkbox"
                checked={allSelected}
                ref={(el) => {
                  if (el) el.indeterminate = someSelected && !allSelected;
                }}
                onChange={onToggleAll}
                className="size-4 rounded border-border accent-brand"
              />
              {s.selectAll(shown)}
            </label>
          ) : null}
          {hasFilters ? (
            <>
              <span className="tabular-nums">{s.showingFiltered(shown, total)}</span>
              <button
                type="button"
                onClick={() =>
                  onFilter({ kind: 'all', category: 'all', query: '', sort: filter.sort })
                }
                className={`${button.base} ${button.ghost} px-2 py-1 text-xs`}
              >
                {s.clearFilters}
              </button>
            </>
          ) : null}
        </div>
        <label className="flex items-center gap-2 text-xs text-muted">
          <Switch label={s.compact} checked={compact} onChange={onCompact} />
          {s.compact}
        </label>
      </div>
    </div>
  );
}

function KindChips({
  total,
  counts,
  kind,
  onKind,
}: {
  total: number;
  counts: Record<ReportKind, number>;
  kind: ReportKind | 'all';
  onKind: (kind: ReportKind | 'all') => void;
}) {
  return (
    <div role="group" aria-label={s.kindFilter} className="flex flex-wrap items-center gap-1.5">
      <button
        type="button"
        aria-pressed={kind === 'all'}
        onClick={() => onKind('all')}
        className={`${chip.base} ${kind === 'all' ? chip.on : chip.off}`}
      >
        {s.all(total)}
      </button>
      {KINDS.map((k) => (
        <button
          key={k}
          type="button"
          aria-pressed={kind === k}
          onClick={() => onKind(k)}
          className={`${chip.base} ${kind === k ? chip.on : chip.off}`}
        >
          {s.kindChip(s.kinds[k], counts[k])}
        </button>
      ))}
    </div>
  );
}

function SearchAndSelects({
  filter,
  onFilter,
}: {
  filter: ReportFilter;
  onFilter: (next: ReportFilter) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="relative min-w-[14rem] flex-1">
        <Search
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted"
          aria-hidden="true"
        />
        <input
          type="search"
          aria-label={s.searchLabel}
          value={filter.query}
          onChange={(e) => onFilter({ ...filter, query: e.target.value })}
          placeholder={s.searchPlaceholder}
          className="h-9 w-full rounded-lg border border-border bg-bg pr-8 pl-9 text-sm text-ink placeholder:text-muted focus:border-brand focus:outline-none"
        />
        {filter.query ? (
          <button
            type="button"
            aria-label={s.clearSearch}
            onClick={() => onFilter({ ...filter, query: '' })}
            className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-0.5 text-muted hover:text-ink"
          >
            <X className="size-3.5" aria-hidden="true" />
          </button>
        ) : null}
      </div>
      <Select<ReportCategory | 'all'>
        label={s.categoryLabel}
        value={filter.category}
        options={[
          { value: 'all', label: s.allCategories },
          ...CATEGORIES.map((c) => ({ value: c, label: CATEGORY_LABELS[c] })),
        ]}
        onChange={(category) => onFilter({ ...filter, category })}
        className="h-9 w-48"
      />
      <Select<ReportSort>
        label={s.sortLabel}
        value={filter.sort}
        options={SORTS.map((sort) => ({ value: sort, label: s.sorts[sort] }))}
        onChange={(sort) => onFilter({ ...filter, sort })}
        className="h-9 w-44"
      />
    </div>
  );
}
