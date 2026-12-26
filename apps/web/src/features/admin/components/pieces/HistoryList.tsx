// «Historial»: everything uploaded, published, restored and withdrawn, by day, with its filters.
import { useState } from 'react';
import { Link } from 'react-router';
import type { PieceEvent } from '@qv/schema/http';
import { useDebounced } from '../../../../shared/hooks/useDebounced';
import { paths } from '../../../../shared/lib/paths';
import { Badge } from '../../../../shared/ui/Badge';
import type { BadgeTone } from '../../../../shared/ui/Badge';
import { Skeleton } from '../../../../shared/ui/Loading';
import { ErrorWithRetry } from '../../../../shared/ui/Notice';
import { button, card } from '../../../../shared/ui/styles';
import { usePieceHistory, usePlaceNames } from '../../hooks/usePieces';
import { changeText, dayOf, groupsOf, timeOf } from '../../model/pieces';
import { piecesStrings } from '../../model/strings/pieces.strings';
import { HistoryFilters, NO_FILTERS, queryOf } from './HistoryFilters';
import { PublicationTabs } from './PublicationTabs';
import { historyListStrings } from './strings/HistoryList.strings';

const s = historyListStrings;
const TONE: Record<PieceEvent['action'], BadgeTone> = {
  upload: 'neutral',
  publish: 'ok',
  restore: 'brand',
  withdraw: 'danger',
};

function EventRow({ event: e, place }: { event: PieceEvent; place: string | null }) {
  const isNew = e.summary !== null && e.version === 1;
  const what =
    e.reason !== null
      ? s.reason(e.reason)
      : e.action === 'restore'
        ? null
        : changeText(e.kind, e.summary, isNew);
  return (
    <li className="flex flex-wrap items-start gap-x-3.5 gap-y-1.5 px-4 py-3.5 sm:px-5">
      <span className="w-10 flex-none text-muted tabular-nums">{timeOf(e.at)}</span>
      <span className="w-17 flex-none text-xs leading-5 font-medium text-muted">
        {piecesStrings.kind[e.kind]}
      </span>
      <div className="min-w-0 flex-[1_1_16rem] space-y-0.5">
        <Link
          to={paths.adminPiece(e.item)}
          className="font-semibold break-words text-ink hover:underline"
        >
          {e.title}
        </Link>
        <p className="break-words text-muted">{[place, what].filter(Boolean).join('. ')}</p>
      </div>
      <Badge tone={TONE[e.action]}>{piecesStrings.actions[e.action]}</Badge>
      <span className="w-40 flex-none">
        <span className="block text-ink">
          {e.action === 'restore' && e.from !== null
            ? s.back(e.from, e.version)
            : s.version(e.version)}
        </span>
        <span className="block truncate text-muted" title={e.by}>
          {s.by(e.by)}
        </span>
      </span>
    </li>
  );
}

function Days({ events }: { events: PieceEvent[] }) {
  const { placeName } = usePlaceNames();
  return groupsOf(events, (e) => dayOf(e.at)).map(([day, own]) => (
    <section key={day} className="mt-6">
      <h2 className="text-base font-semibold">{day}</h2>
      <ul className={`${card} mt-3 divide-y divide-border text-sm`}>
        {own.map((e) => (
          <EventRow
            key={`${e.at} ${e.action} ${e.item} ${String(e.version)}`}
            event={e}
            place={placeName(e)}
          />
        ))}
      </ul>
    </section>
  ));
}

export function HistoryList() {
  const [filters, setFilters] = useState(NO_FILTERS);
  const history = usePieceHistory(queryOf({ ...filters, q: useDebounced(filters.q.trim(), 300) }));
  const events = history.data?.pages.flatMap((p) => p.events);
  return (
    <>
      <PublicationTabs />
      <HistoryFilters filters={filters} onChange={setFilters} />
      {history.isError ? (
        <ErrorWithRetry error={history.error} onRetry={() => void history.refetch()} />
      ) : !events ? (
        <Skeleton className="mt-6 h-64 w-full" />
      ) : events.length ? (
        <Days events={events} />
      ) : (
        <p className={`${card} mt-6 px-5 py-10 text-center text-sm text-muted`}>{s.none}</p>
      )}
      {history.hasNextPage ? (
        <button
          type="button"
          className={`${button.base} ${button.secondary} mt-6`}
          disabled={history.isFetchingNextPage}
          onClick={() => void history.fetchNextPage()}
        >
          {s.older}
        </button>
      ) : null}
    </>
  );
}
