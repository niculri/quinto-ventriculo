// «Atlas anatomía»: every plate of the atlases that names what one searches, with its labels highlighted. Before the
// first search the box sits alone in the middle; Enter searches, and while reading the results the box stays on top.
import { useQuery } from '@tanstack/react-query';
import { Search } from 'lucide-react';
import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { useApi } from '../../../shared/hooks/useApi';
import { useTitle } from '../../../shared/hooks/useTitle';
import { scrollPageTo } from '../../../shared/lib/pageScroll';
import { paths } from '../../../shared/lib/paths';
import { Breadcrumbs } from '../../../shared/ui/Breadcrumbs';
import { pageTitle, chip, page } from '../../../shared/ui/styles';
import { Notice } from '../../../shared/ui/Notice';
import { atlasUpdating, plateBooksQuery } from '../api/queries';
import { PlateResults } from '../components/PlateResults';
import { PlateSearchBox } from '../components/PlateSearchBox';
import { usePlateSearch } from '../hooks/usePlateSearch';
import { usePlateView } from '../hooks/usePlateView';
import { queryParams, readQuery } from '../model/searchState';
import type { PlateQuery } from '../model/searchState';
import { platesPageStrings as s } from './strings/PlatesPage.strings';

export function PlatesPage() {
  const [params, setParams] = useSearchParams();
  const query = readQuery(params);
  const [text, setText] = useState(query.q);
  const [shown, setShown] = useState(query.q);
  if (shown !== query.q) {
    setShown(query.q);
    if (text.trim() !== query.q) setText(query.q);
  }
  const search = usePlateSearch(query);
  const booksQuery = useQuery(plateBooksQuery(useApi()));
  const books = booksQuery.data?.books ?? [];
  const updating = atlasUpdating(booksQuery.error) || atlasUpdating(search.first.error);
  const view = usePlateView();
  useTitle(s.title);

  const change = (next: PlateQuery) => setParams(queryParams(next), { replace: true });
  const submit = (q: string) => {
    setText(q);
    if (q.trim() === query.q.trim() && !query.literal) return;
    change({ ...query, q, literal: false });
    scrollPageTo({ top: 0 });
  };

  if (!search.active && !updating)
    return (
      <div className={page}>
        <Breadcrumbs items={[{ label: s.home, to: paths.home }, { label: s.title }]} />
        <div className="mx-auto flex min-h-[calc(100dvh-16rem)] max-w-2xl flex-col items-center justify-center pb-16 text-center">
          <h1 className={`${pageTitle} text-3xl`}>{s.title}</h1>
          <p className="mt-2 text-sm text-muted">{s.intro}</p>
          <div className="mt-6 w-full">
            <PlateSearchBox text={text} onText={setText} onSearch={submit} big />
          </div>
          <h2 className="mt-6 text-meta font-semibold text-muted">{s.tryWith}</h2>
          <ul className="mt-2 flex flex-wrap justify-center gap-2">
            {s.examples.map((term) => (
              <li key={term}>
                <button
                  type="button"
                  onClick={() => submit(term)}
                  className={`${chip.base} ${chip.off}`}
                >
                  <Search className="size-3.5 text-muted" aria-hidden="true" />
                  {term}
                </button>
              </li>
            ))}
          </ul>
        </div>
      </div>
    );

  return (
    <div className={page}>
      <Breadcrumbs items={[{ label: s.home, to: paths.home }, { label: s.title }]} />
      <h1 className={pageTitle}>{s.title}</h1>
      <div className="sticky top-16 z-20 -mx-2 mt-3 bg-bg px-2 py-2">
        <PlateSearchBox text={text} onText={setText} onSearch={submit} big={false} />
      </div>
      {updating ? (
        <div className="mt-5">
          <Notice tone="info" title={s.updating.title}>
            {s.updating.text}
          </Notice>
        </div>
      ) : (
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
      )}
    </div>
  );
}
