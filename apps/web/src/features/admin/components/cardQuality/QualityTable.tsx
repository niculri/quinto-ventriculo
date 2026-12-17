// The cards of «Calidad de las tarjetas» as a dense table: search, columns to sort by, why each one is suspicious, and
// each card opened over the page, as in Anki, without leaving it.
import { useState } from 'react';
import { ArrowDown, ArrowUp, ExternalLink, Search } from 'lucide-react';
import { Link } from 'react-router';
import { paths } from '../../../../shared/lib/paths';
import { badgeClass } from '../../../../shared/ui/Badge';
import { Skeleton } from '../../../../shared/ui/Loading';
import { card } from '../../../../shared/ui/styles';
import { CardViewer } from '../../../decks/components/CardViewer';
import {
  interval,
  percent,
  rateText,
  reasonText,
  seconds,
  shownRows,
} from '../../model/cardQuality';
import type { QualityRow, QualitySort } from '../../model/cardQuality';
import { qualityTableStrings as s } from './strings/QualityTable.strings';

type Column = Exclude<QualitySort, 'order'>;
const COLUMNS: readonly Column[] = ['students', 'first', 'reviews', 'expected', 'time', 'hidden'];
/** What the viewer needs of a row: it reads the card itself by its note and ord. */
const asCard = (r: QualityRow) => ({
  noteGuid: r.noteGuid,
  ord: r.ord,
  deckId: r.deckId,
  code: r.code,
  version: r.version,
  kind: r.kind,
  text: r.text ?? '',
});
const keyOf = (r: QualityRow) => `${r.noteGuid}:${String(r.ord)}`;

function Figure({ value, detail }: { value: string; detail?: string | undefined }) {
  return (
    <td className="px-3 py-2.5 text-right align-top whitespace-nowrap tabular-nums">
      <span className="block text-sm font-semibold text-ink">{value}</span>
      {detail ? <span className="block text-xs text-muted">{detail}</span> : null}
    </td>
  );
}

function Marks({ row: r }: { row: QualityRow }) {
  const extra = [
    r.flagged ? s.flagged(r.flagged) : null,
    r.leeches ? s.leeches(r.leeches) : null,
  ].filter(Boolean);
  if (!r.reasons.length && !extra.length && !r.openReports) return null;
  return (
    <span className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs">
      {r.reasons.map((reason) => (
        <span key={reason} className={badgeClass('danger')}>
          {reasonText(reason)}
        </span>
      ))}
      {extra.length ? <span className="text-muted">{extra.join(' · ')}</span> : null}
      {r.openReports ? (
        <Link to={paths.adminReports} className="font-medium text-brand hover:underline">
          {s.reports(r.openReports)}
        </Link>
      ) : null}
    </span>
  );
}

function Row({ row: r, onOpen }: { row: QualityRow; onOpen: () => void }) {
  return (
    <tr className="hover:bg-surface-2">
      <th
        scope="row"
        className="sticky left-0 z-[1] max-w-[22rem] min-w-[16rem] bg-inherit px-4 py-2.5 text-left align-top font-normal sm:px-5"
      >
        <span className="flex items-start gap-2">
          <button
            type="button"
            onClick={onOpen}
            className="min-w-0 flex-1 text-left hover:text-brand"
          >
            <span className="block truncate text-sm text-ink">{r.text ?? r.code ?? ''}</span>
            <span className="block truncate text-xs text-muted">
              {[r.code, r.version === null ? null : s.version(r.version), r.deckLabel]
                .filter(Boolean)
                .join(' · ')}
            </span>
          </button>
          {r.explorer ? (
            <Link
              to={r.explorer}
              aria-label={s.explorer}
              title={s.explorer}
              className="mt-0.5 text-muted hover:text-brand"
            >
              <ExternalLink className="size-3.5" aria-hidden="true" />
            </Link>
          ) : null}
        </span>
        <Marks row={r} />
      </th>
      <Figure value={String(r.students)} />
      <Figure
        value={rateText(r.firstView)}
        detail={r.firstView ? interval(r.firstView) : undefined}
      />
      <Figure value={rateText(r.reviews)} detail={r.reviews ? interval(r.reviews) : undefined} />
      <Figure
        value={r.predicted ? percent(r.predicted.expected) : rateText(null)}
        detail={r.predicted ? s.of(r.predicted.n) : undefined}
      />
      <Figure value={seconds(r.medianMs)} />
      <Figure
        value={String(r.suspended + r.buried)}
        detail={s.hiddenDetail(r.suspended, r.buried)}
      />
    </tr>
  );
}

function Head({
  sort,
  descending,
  onSort,
}: {
  sort: QualitySort;
  descending: boolean;
  onSort: (c: Column) => void;
}) {
  const Arrow = descending ? ArrowDown : ArrowUp;
  return (
    <thead>
      <tr className="border-b border-border text-xs text-muted">
        <th
          scope="col"
          className="sticky left-0 z-[1] bg-surface px-4 py-2.5 text-left font-medium sm:px-5"
        >
          {s.columns.card}
        </th>
        {COLUMNS.map((c) => (
          <th
            key={c}
            scope="col"
            aria-sort={sort === c ? (descending ? 'descending' : 'ascending') : undefined}
            className="px-3 py-2.5 text-right font-medium whitespace-nowrap"
          >
            <button
              type="button"
              onClick={() => {
                onSort(c);
              }}
              aria-label={s.sortBy(s.columns[c])}
              className={`inline-flex items-center gap-1 hover:text-ink ${sort === c ? 'text-ink' : ''}`}
            >
              {s.columns[c]}
              {sort === c ? <Arrow className="size-3" aria-hidden="true" /> : null}
            </button>
          </th>
        ))}
      </tr>
    </thead>
  );
}

function Toolbar({
  text,
  onText,
  shown,
  all,
}: {
  text: string;
  onText: (t: string) => void;
  shown: number;
  all: number;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3 sm:px-5">
      <label className="relative w-full max-w-sm">
        <span className="sr-only">{s.search}</span>
        <Search
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted"
          aria-hidden="true"
        />
        <input
          type="search"
          value={text}
          onChange={(e) => {
            onText(e.target.value);
          }}
          placeholder={s.search}
          className="h-9 w-full rounded-lg border border-border bg-surface pr-3 pl-9 text-sm outline-none focus:border-brand"
        />
      </label>
      <p aria-live="polite" className="text-xs text-muted tabular-nums">
        {s.shown(shown, all)}
      </p>
    </div>
  );
}

export function QualityTable({
  rows,
  loading,
  empty,
  label,
}: {
  rows: QualityRow[];
  loading: boolean;
  empty: string;
  label: string;
}) {
  const [text, setText] = useState('');
  const [sort, setSort] = useState<QualitySort>('order');
  const [descending, setDescending] = useState(true);
  const [open, setOpen] = useState<number | null>(null);
  const shown = shownRows(rows, text, sort, descending);
  const onSort = (c: Column) => {
    setDescending(sort === c ? !descending : true);
    setSort(c);
  };
  if (loading) {
    return (
      <div className={`${card} mt-3 space-y-3 p-4 sm:p-5`} aria-hidden="true">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <Skeleton key={i} className="h-10 w-full" />
        ))}
      </div>
    );
  }
  if (!rows.length)
    return <p className={`${card} mt-3 px-4 py-3 text-sm text-muted sm:px-5`}>{empty}</p>;
  return (
    <div className={`${card} mt-3 overflow-hidden`}>
      <Toolbar text={text} onText={setText} shown={shown.length} all={rows.length} />
      {shown.length ? (
        <div
          role="region"
          aria-label={label}
          tabIndex={0}
          className="relative overflow-x-auto focus-visible:outline-2 focus-visible:outline-brand"
        >
          <table aria-label={label} className="w-full min-w-[54rem] text-sm">
            <Head sort={sort} descending={descending} onSort={onSort} />
            <tbody className="divide-y divide-border bg-surface">
              {shown.map((r) => (
                <Row
                  key={keyOf(r)}
                  row={r}
                  onOpen={() => {
                    setOpen(shown.indexOf(r));
                  }}
                />
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="px-4 py-3 text-sm text-muted sm:px-5">{s.noMatch}</p>
      )}
      {open !== null && shown[open] ? (
        <CardViewer
          cards={shown.map(asCard)}
          index={open}
          onIndexChange={setOpen}
          onClose={() => {
            setOpen(null);
          }}
        />
      ) : null}
    </div>
  );
}
