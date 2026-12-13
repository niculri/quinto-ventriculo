// «Atlas anatomía»: every plate of the atlases that names what one searches, with its labels highlighted. The search, the
// books kept and «as typed» live in the URL; the text goes there 250 ms after the last key.
import { useQuery } from '@tanstack/react-query';
import { Search } from 'lucide-react';
import { useEffect, useEffectEvent, useState } from 'react';
import { useSearchParams } from 'react-router';
import { useApi } from '../../../shared/hooks/useApi';
import { useDebounced } from '../../../shared/hooks/useDebounced';
import { useTitle } from '../../../shared/hooks/useTitle';
import { paths } from '../../../shared/lib/paths';
import { Breadcrumbs } from '../../../shared/ui/Breadcrumbs';
import { chip, page } from '../../../shared/ui/styles';
import { Notice } from '../../../shared/ui/Notice';
import { atlasUpdating, plateBooksQuery } from '../api/queries';
import { PlateResults } from '../components/PlateResults';
import { usePlateSearch } from '../hooks/usePlateSearch';
import { usePlateView } from '../hooks/usePlateView';
import { queryParams, readQuery } from '../model/searchState';
import type { PlateQuery } from '../model/searchState';
import { platesPageStrings as s } from './strings/PlatesPage.strings';

const TYPING_MS = 250;

export function PlatesPage() {
  const [params, setParams] = useSearchParams();
  const query = readQuery(params);
  const [text, setText] = useState(query.q);
  const [shown, setShown] = useState(query.q);
  if (shown !== query.q) {
    setShown(query.q);
    if (text.trim() !== query.q) setText(query.q);
  }
  const typed = useDebounced(text, TYPING_MS);
  const search = usePlateSearch(query);
  const booksQuery = useQuery(plateBooksQuery(useApi()));
  const books = booksQuery.data?.books ?? [];
  const updating = atlasUpdating(booksQuery.error) || atlasUpdating(search.first.error);
  const view = usePlateView();
  useTitle(s.title);

  const change = (next: PlateQuery) => setParams(queryParams(next), { replace: true });
  const afterTyping = useEffectEvent((q: string) => {
    if (q.trim() !== query.q.trim()) change({ ...query, q, literal: false });
  });
  useEffect(() => afterTyping(typed), [typed]);

  return (
    <div className={page}>
      <Breadcrumbs items={[{ label: s.home, to: paths.home }, { label: s.title }]} />
      <h1 className="font-serif text-3xl font-semibold tracking-tight">{s.title}</h1>
      <div className="relative mt-5">
        <Search
          className="pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2 text-muted"
          aria-hidden="true"
        />
        <input
          type="search"
          autoFocus
          autoComplete="off"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={s.placeholder}
          aria-label={s.label}
          className="h-12 w-full rounded-xl border border-border bg-surface pr-4 pl-11 text-base outline-none focus:border-brand focus-visible:outline-none"
        />
      </div>
      {updating ? (
        <div className="mt-5">
          <Notice tone="info" title={s.updating.title}>
            {s.updating.text}
          </Notice>
        </div>
      ) : search.active ? (
        <section aria-label={s.results}>
          <PlateResults
            search={search}
            query={query}
            books={books}
            view={view}
            onChange={(next) => {
              setText(next.q);
              change(next);
            }}
          />
        </section>
      ) : (
        <>
          <p className="mt-3 text-sm text-muted">{s.intro}</p>
          <div className="mt-6">
            <h2 className="text-meta font-semibold text-muted">{s.tryWith}</h2>
            <ul className="mt-2 flex flex-wrap gap-2">
              {s.examples.map((term) => (
                <li key={term}>
                  <button
                    type="button"
                    onClick={() => setText(term)}
                    className={`${chip.base} ${chip.off}`}
                  >
                    <Search className="size-3.5 text-muted" aria-hidden="true" />
                    {term}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </>
      )}
    </div>
  );
}
