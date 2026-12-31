// The search page's results: how to search, an error, loading, «nothing for», or each note with its sections.
import { useEffect } from 'react';
import { Link } from 'react-router';
import type { Catalog } from '@qv/schema';
import { useApi } from '../../../shared/hooks/useApi';
import { countClick, countFriction } from '../../usage/api/count';
import { Notice, errorMessage } from '../../../shared/ui/Notice';
import { withContactLink } from '../../../shared/ui/ContactLink';
import { Skeleton } from '../../../shared/ui/Loading';
import { card } from '../../../shared/ui/styles';
import { paths } from '../../../shared/lib/paths';
import { ListMark } from '../../catalog/components/AdminMarks';
import type { useSearch } from '../hooks/useSearch';
import { resultLink } from '../model/results';
import type { ResultGroup } from '../model/results';
import { Snippet } from './Snippet';
import { searchResultsStrings as s } from './strings/SearchResults.strings';

function EmptySearch({ query, onAtlas }: { query: string; onAtlas: () => void }) {
  return (
    <div className="text-sm text-muted">
      <p>
        {s.nothingFor}
        {query}
        {s.nothingAfter}
      </p>
      <p className="mt-3 flex flex-wrap gap-x-5 gap-y-2">
        <Link
          to={paths.platesSearch(query)}
          onClick={onAtlas}
          className="font-medium text-brand hover:underline"
        >
          {s.searchAtlas(query)}
        </Link>
        <Link to={paths.courses} className="font-medium text-brand hover:underline">
          {s.career}
        </Link>
      </p>
    </div>
  );
}

export function SearchResults({
  search: { results, active, isPending, isError, error, query },
  groups,
  catalog,
  onOpen,
}: {
  search: ReturnType<typeof useSearch>;
  groups: ResultGroup[];
  catalog: Catalog | undefined;
  onOpen: () => void;
}) {
  const api = useApi();
  const empty = active && !isError && !isPending && groups.length === 0;
  useEffect(() => {
    if (empty) countFriction(api, 'empty_search', '/search');
  }, [api, empty, query]);
  if (!active) return <p className="text-sm text-muted">{s.howTo}</p>;
  if (isError) return <Notice title={s.failed}>{withContactLink(errorMessage(error))}</Notice>;
  if (isPending) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-24 w-full" />
      </div>
    );
  }
  if (groups.length === 0) {
    return <EmptySearch query={query} onAtlas={() => countClick(api, 'search.atlas')} />;
  }
  return (
    <>
      <p className="mb-4 text-sm text-muted">
        {results.length} {s.sections(results.length)}
        {s.in}
        {groups.length} {s.notes(groups.length)}
      </p>
      <ol className="space-y-4">
        {groups.map((g) => (
          <li key={g.noteSlug} className={`${card} p-5`}>
            <p className="text-meta font-semibold text-muted">{g.courseName}</p>
            <Link
              to={resultLink({ ...g, anchor: '' }, catalog)}
              onClick={onOpen}
              className="font-serif text-xl font-semibold text-ink hover:text-brand"
            >
              {g.noteTitle}
            </Link>
            <ListMark thing={['note', g.noteId]} />
            <ul className="mt-3 space-y-3 border-l border-border pl-4">
              {g.sections.map((section) => (
                <li key={section.anchor}>
                  <Link to={resultLink(section, catalog)} onClick={onOpen} className="group block">
                    <span className="text-sm font-medium text-brand group-hover:underline">
                      {section.section}
                    </span>
                    <p className="mt-0.5 text-sm leading-relaxed text-muted">
                      <Snippet text={section.snippet} />
                    </p>
                  </Link>
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ol>
      <p className="mt-6 text-sm text-muted">
        <Link
          to={paths.platesSearch(query)}
          onClick={() => countClick(api, 'search.atlas')}
          className="font-medium text-brand hover:underline"
        >
          {s.searchAtlas(query)}
        </Link>
      </p>
    </>
  );
}
