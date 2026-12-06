// How many plates name the search («12 láminas nombran «x»» or «Ninguna lámina nombra «x» tal cual»), how many are
// similar and, while there are more pages, how many are shown.
import { searchSummaryStrings as s } from './strings/SearchSummary.strings';

export function SearchSummary({
  query,
  total,
  similar,
  shown,
}: {
  query: string;
  total: number;
  similar: number;
  shown: number;
}) {
  const exact = total - similar;
  return (
    <p className="mb-3 min-h-[1.4em] text-[0.86rem] text-muted" aria-live="polite">
      {total
        ? (exact ? s.exact(exact, query) : s.noExact(query)) +
          (similar ? s.similar(similar) : '') +
          (shown < total ? s.shown(shown) : '')
        : ''}
    </p>
  );
}
