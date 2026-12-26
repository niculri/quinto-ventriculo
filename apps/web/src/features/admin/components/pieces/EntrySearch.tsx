// The story of a card, a question or a section of a piece: found by its code or its words, with the versions that
// changed it.
import { useId, useState } from 'react';
import type { PieceKind } from '@qv/schema/http';
import { useDebounced } from '../../../../shared/hooks/useDebounced';
import { formatDate } from '../../../../shared/lib/dates';
import { ErrorWithRetry } from '../../../../shared/ui/Notice';
import { card } from '../../../../shared/ui/styles';
import { usePieceEntries } from '../../hooks/usePieces';
import { historyListStrings } from './strings/HistoryList.strings';
import { pieceVersionsStrings } from './strings/PieceVersions.strings';

const s = pieceVersionsStrings;
const SEARCHED: Partial<Record<PieceKind, keyof typeof s.search>> = {
  deck: 'cards',
  gymkana: 'cards',
  quiz: 'questions',
  note: 'sections',
};

/** Those the database gives at most. */
const LIMIT = 20;

function Found({ id, q }: { id: string; q: string }) {
  const { data, error, refetch } = usePieceEntries(id, q);
  if (error) return <ErrorWithRetry error={error} onRetry={() => void refetch()} />;
  if (!data) return null;
  if (!data.length) return <p className="mt-3 text-sm text-muted">{s.nothing}</p>;
  return (
    <ul className={`${card} mt-3 divide-y divide-border text-sm`}>
      {data.map((entry) => (
        <li key={entry.key} className="px-4 py-3 sm:px-5">
          <p className="font-semibold break-words text-ink">{entry.code ?? entry.text}</p>
          {entry.code ? <p className="break-words text-muted">{entry.text}</p> : null}
          <ul className="mt-1.5 text-muted">
            {entry.history.map((h) => (
              <li key={h.version}>
                {historyListStrings.version(h.version)} · {s.entry[h.change]} · {formatDate(h.at)}
              </li>
            ))}
          </ul>
        </li>
      ))}
      {data.length === LIMIT ? (
        <li className="px-4 py-3 text-muted sm:px-5">{s.onlyFirst(LIMIT)}</li>
      ) : null}
    </ul>
  );
}

export function EntrySearch({ id, kind }: { id: string; kind: PieceKind }) {
  const fieldId = useId();
  const [q, setQ] = useState('');
  const asked = useDebounced(q.trim(), 300);
  const what = SEARCHED[kind];
  if (!what) return null;
  return (
    <section className="mt-5">
      <label htmlFor={fieldId} className="block text-sm font-medium text-ink">
        {s.search[what]}
      </label>
      <input
        id={fieldId}
        type="search"
        placeholder={s.placeholder}
        maxLength={100}
        value={q}
        onChange={(e) => setQ(e.target.value)}
        className="mt-1.5 w-full max-w-md rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink outline-none focus-visible:border-brand"
      />
      {asked.length > 1 ? <Found id={id} q={asked} /> : null}
    </section>
  );
}
