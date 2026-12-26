// «Ver cambios»: what a version changes from what was on the site when it was uploaded, twenty at a time.
import { ErrorWithRetry } from '../../../../shared/ui/Notice';
import { Loading } from '../../../../shared/ui/Loading';
import { button } from '../../../../shared/ui/styles';
import { usePieceChanges } from '../../hooks/usePieces';
import { changeName } from '../../model/pieces';
import { BeforeAfter } from './BeforeAfter';
import { pieceVersionsStrings } from './strings/PieceVersions.strings';

const s = pieceVersionsStrings;

export function VersionChanges({ id, version }: { id: string; version: number }) {
  const changes = usePieceChanges(id, version);
  if (!changes.data)
    return changes.isError ? (
      <ErrorWithRetry error={changes.error} onRetry={() => void changes.refetch()} />
    ) : (
      <Loading />
    );
  const all = changes.data.pages.flatMap((p) => p.changes);
  return (
    <div className="mt-4 space-y-4">
      {all.length ? (
        <ul className="space-y-4">
          {all.map((c) => (
            <li key={`${c.change} ${c.key}`} className="space-y-1.5">
              <p className="text-meta font-semibold text-ink">
                {changeName(c)} <span className="font-normal text-muted">{s.change[c.change]}</span>
              </p>
              {c.key.startsWith('@') ? null : <BeforeAfter change={c} />}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-muted">{s.nothingChanges}</p>
      )}
      {changes.isFetchNextPageError ? (
        <ErrorWithRetry error={changes.error} onRetry={() => void changes.fetchNextPage()} />
      ) : changes.hasNextPage ? (
        <button
          type="button"
          className={`${button.base} ${button.small}`}
          disabled={changes.isFetchingNextPage}
          onClick={() => void changes.fetchNextPage()}
        >
          {s.more}
        </button>
      ) : null}
    </div>
  );
}
