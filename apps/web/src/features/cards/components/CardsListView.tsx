// The cards page's list with its count and «Practicar estas»; while a reading the filters need is on its way, the
// list's places (an empty list first, then the cards, would move).

import { Link } from 'react-router';
import { Dumbbell } from 'lucide-react';
import { paths } from '../../../shared/lib/paths';
import { Skeleton } from '../../../shared/ui/Loading';
import { Notice } from '../../../shared/ui/Notice';
import { button } from '../../../shared/ui/styles';
import type { CardsScope } from '../../catalog/model/scope';
import { cardCount } from '../model/practice';
import type { Matched } from '../model/filters';
import { queryOf } from '../model/urlState';
import { failedOf } from '../model/dayCards';
import type { CardsBodyState } from '../hooks/useCardsBody';
import { useFoldedLectures } from '../hooks/useFoldedLectures';
import { CardList } from './CardList';
import { ListSkeleton } from './ListSkeleton';
import { cardsListViewStrings } from './strings/CardsListView.strings';
import { cardListStrings } from './strings/CardList.strings';

export function CardsListView({
  b,
  scope,
  onOpen,
  reveal,
}: {
  b: CardsBodyState;
  scope: CardsScope;
  onOpen: (m: Matched) => void;
  reveal: string | null;
}) {
  const { state, day, failed, text, result } = b;
  // «Falladas» waits for the answers that say which: an empty list first, then the cards, would move.
  const failedWaiting = state === 'failed' && !failedOf(day.value, failed.data) && !failed.isError;
  const shown = text.waiting || day.waiting || failedWaiting ? null : result;
  const waiting = shown === null;
  const { folded, allFolded, fold, foldAll } = useFoldedLectures(b.lectures);
  return (
    <>
      <div className="mt-3 flex h-10 items-center justify-between gap-3">
        <div className="min-w-0 truncate text-sm text-muted tabular-nums" aria-live="polite">
          {shown === null ? (
            <Skeleton className="h-4 w-40" />
          ) : (
            <>
              {cardsListViewStrings.page.found(
                cardListStrings.notes(shown.matched.length),
                cardsListViewStrings.cards(cardCount(shown.matched)),
              )}
              {b.lectures.length > 1 ? (
                <>
                  {' · '}
                  <button
                    type="button"
                    onClick={foldAll}
                    className="font-medium text-ink underline-offset-2 hover:underline"
                  >
                    {allFolded ? cardsListViewStrings.unfoldAll : cardsListViewStrings.foldAll}
                  </button>
                </>
              ) : null}
            </>
          )}
        </div>
        {b.practice.length && !waiting ? (
          <Link
            to={paths.cardsPractice(scope.node.ref, queryOf(b.params))}
            className={`${button.base} ${button.primary} h-10 flex-none py-0`}
          >
            <Dumbbell className="size-4" aria-hidden="true" /> {cardsListViewStrings.page.practice}
          </Link>
        ) : (
          <span
            aria-disabled="true"
            className={`${button.base} ${button.primary} h-10 flex-none py-0 opacity-50`}
          >
            <Dumbbell className="size-4" aria-hidden="true" /> {cardsListViewStrings.page.practice}
          </span>
        )}
      </div>
      {text.error ? (
        <div className="mt-2">
          <Notice title={cardsListViewStrings.badSearch}>{text.error}</Notice>
        </div>
      ) : null}
      {shown === null ? (
        <ListSkeleton />
      ) : shown.matched.length === 0 ? (
        <p className="mt-8 text-center text-sm text-muted">{cardsListViewStrings.noMatch}</p>
      ) : (
        <CardList
          lectures={b.lectures}
          lectureTitle={b.lectureTitles}
          hideAnswers={b.hideAnswers}
          thumbs={b.thumbs}
          onOpen={onOpen}
          reveal={reveal}
          folded={folded}
          onFold={fold}
        />
      )}
    </>
  );
}
