// What a search shows under the box: the correction and the synonyms, the books, the switches, how many plates and the
// grid, with the viewer of the plate opened.
import { useState } from 'react';
import type { PlateBook } from '@qv/schema/plates';
import { useActivityRecorder } from '../../usage/api/context';
import { ApiRequestError } from '../../../shared/lib/api';
import { ErrorWithRetry, Notice } from '../../../shared/ui/Notice';
import { Loading } from '../../../shared/ui/Loading';
import type { PlateSearchState } from '../hooks/usePlateSearch';
import type { PlateViewState } from '../hooks/usePlateView';
import { joinVolumes } from '../model/bookGroups';
import { toggleBooks } from '../model/searchState';
import type { PlateQuery } from '../model/searchState';
import { BookChips } from './BookChips';
import { PlateGrid } from './PlateGrid';
import { plateRef } from './PlateCard';
import { PlateViewer } from './PlateViewer';
import type { OpenPlate } from './PlateViewer';
import { SearchSummary } from './SearchSummary';
import { CorrectionNotice, SynonymsNotice } from './SearchNotices';
import { ViewSwitches } from './ViewSwitches';
import { plateCardStrings } from './strings/PlateCard.strings';

const shortName = (b: PlateBook) => b.shortTitle;
const fullName = (b: PlateBook) => (b.edition ? `${b.shortTitle} ${b.edition}` : b.shortTitle);

/**
 * Before the first answer: loading, or why it failed. A search the API refuses (one of too many words) would fail the
 * same way again: it says why, without «Reintentar».
 */
function Waiting({ search }: { search: PlateSearchState }) {
  const error = search.first.error;
  if (error instanceof ApiRequestError && error.status === 400) {
    return (
      <div className="mx-auto max-w-lg py-16">
        <Notice tone="info" title={error.message} />
      </div>
    );
  }
  return search.first.isError ? (
    <ErrorWithRetry error={error} onRetry={() => void search.first.refetch()} />
  ) : (
    <div aria-busy="true" className="py-10">
      <Loading />
    </div>
  );
}

export function PlateResults({
  search,
  query,
  books,
  view,
  onChange,
}: {
  search: PlateSearchState;
  query: PlateQuery;
  books: PlateBook[];
  view: PlateViewState;
  onChange: (next: PlateQuery) => void;
}) {
  const [open, setOpen] = useState<OpenPlate | null>(null);
  const recorder = useActivityRecorder();
  const data = search.first.data;
  if (!data) return <Waiting search={search} />;
  const shown = data.corrected ?? data.query;
  const byId = new Map(books.map((b) => [b.id, b]));
  const label = (id: string) => {
    const b = byId.get(id);
    return b ? fullName(b) : id;
  };
  const order = (id: string) => {
    const at = books.findIndex((b) => b.id === id);
    return at < 0 ? books.length : at;
  };
  const counts = joinVolumes(
    data.books
      .toSorted((a, b) => order(a.id) - order(b.id))
      .map((b) => {
        const book = byId.get(b.id);
        return {
          id: b.id,
          label: book ? shortName(book) : b.id,
          count: b.count,
          similar: b.similar,
        };
      }),
  );

  return (
    <>
      <CorrectionNotice
        typed={query.q.trim()}
        corrected={data.corrected}
        suggestion={search.suggestion}
        onAsTyped={() => onChange({ ...query, literal: true })}
        onCorrected={(q) => onChange({ ...query, q, literal: false })}
      />
      <SynonymsNotice query={shown} synonyms={data.synonyms} />
      <BookChips
        books={counts}
        selected={query.books}
        onToggle={(ids) => onChange({ ...query, books: toggleBooks(query.books, ids) })}
      />
      {data.total ? (
        <div className="mt-3.5 mb-4 pl-0.5">
          <ViewSwitches state={view} />
        </div>
      ) : null}
      <SearchSummary
        query={shown}
        total={data.total}
        similar={data.similar}
        shown={search.plates.length}
      />
      <PlateGrid
        plates={search.plates}
        bookLabel={label}
        query={shown}
        highlight={view.view.highlight}
        names={view.view.names}
        hasMore={search.next !== null || search.loadingMore}
        loadingMore={search.loadingMore}
        onMore={search.loadMore}
        onOpen={(plate) => {
          recorder?.push({ kind: 'plate_open', plate: plate.id });
          setOpen({ plate, source: plateCardStrings.source(label(plate.bookId), plateRef(plate)) });
        }}
      />
      <PlateViewer open={open} query={shown} view={view} onClose={() => setOpen(null)} />
    </>
  );
}
