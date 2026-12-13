// The plates found, in a grid: those that name the search first, then «Resultados parecidos», and «Mostrar más» while
// there are more pages.
import type { ReactNode } from 'react';
import type { PlateResult } from '@qv/schema/plates';
import { button } from '../../../shared/ui/styles';
import { PlateCard } from './PlateCard';
import { plateGridStrings as s } from './strings/PlateGrid.strings';

export function PlateGrid({
  plates,
  bookLabel,
  query,
  highlight,
  names,
  hasMore,
  loadingMore,
  onMore,
  onOpen,
}: {
  plates: PlateResult[];
  bookLabel: (id: string) => string;
  query: string;
  highlight: boolean;
  names: boolean;
  hasMore: boolean;
  loadingMore: boolean;
  onMore: () => void;
  onOpen: (plate: PlateResult) => void;
}) {
  if (!plates.length) return <p className="py-10 text-center text-muted">{s.empty(query)}</p>;
  const firstSimilar = plates.findIndex((p) => p.similar);
  return (
    <>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(15.5rem,1fr))] items-start gap-4">
        {plates.map((plate, i) => (
          <PlateSlot key={plate.id} separator={i === firstSimilar} query={query}>
            <PlateCard
              plate={plate}
              book={bookLabel(plate.bookId)}
              query={query}
              highlight={highlight}
              names={names}
              onOpen={() => onOpen(plate)}
            />
          </PlateSlot>
        ))}
      </div>
      {hasMore ? (
        <div className="mt-6 flex justify-center">
          <button
            type="button"
            onClick={onMore}
            aria-disabled={loadingMore}
            className={`${button.base} ${button.secondary} min-w-36 aria-disabled:pointer-events-none aria-disabled:opacity-60`}
          >
            {loadingMore ? s.loadingMore : s.more}
          </button>
        </div>
      ) : null}
    </>
  );
}

function PlateSlot({
  separator,
  query,
  children,
}: {
  separator: boolean;
  query: string;
  children: ReactNode;
}) {
  if (!separator) return children;
  return (
    <>
      <div className="col-span-full mt-4 flex flex-col gap-1 border-t border-border pt-4">
        <h2 className="font-serif text-xl font-semibold">{s.similar}</h2>
        <p className="text-sm text-muted">{s.similarHint(query)}</p>
      </div>
      {children}
    </>
  );
}
