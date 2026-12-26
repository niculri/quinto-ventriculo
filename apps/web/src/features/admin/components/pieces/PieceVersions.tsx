// A piece: what the students have of it, the story of one of its cards, its versions and taking it off the site.
import { useState } from 'react';
import type { PieceDetail } from '@qv/schema/http';
import { Loading } from '../../../../shared/ui/Loading';
import { ErrorWithRetry } from '../../../../shared/ui/Notice';
import { button, card } from '../../../../shared/ui/styles';
import { usePiece, usePlaceNames } from '../../hooks/usePieces';
import { piecesStrings } from '../../model/strings/pieces.strings';
import { AdminSectionTitle } from '../AdminSectionTitle';
import { Done } from './Done';
import { EntrySearch } from './EntrySearch';
import { MoveDialog } from './MoveDialog';
import { VersionRow } from './VersionRow';
import { moveDialogStrings } from './strings/MoveDialog.strings';
import { pieceVersionsStrings } from './strings/PieceVersions.strings';

const s = pieceVersionsStrings;

function Versions({ piece }: { piece: PieceDetail }) {
  const { placeName } = usePlaceNames();
  /** The version it goes to; null: off the site. */
  const [moving, setMoving] = useState<{ to: number | null } | null>(null);
  const [done, setDone] = useState('');
  const kind = piecesStrings.kind[piece.kind];
  return (
    <>
      <AdminSectionTitle title={piece.title} />
      <p className="mt-1 text-sm text-muted">
        {s.where(kind, placeName(piece))}. {piece.live ? s.live(piece.live) : s.notLive}
        {piece.withdrawnReason ? ` ${piecesStrings.withdrawn(piece.withdrawnReason)}` : ''}
      </p>
      {done ? <Done>{done}</Done> : null}
      <EntrySearch id={piece.id} kind={piece.kind} />
      <ul className={`${card} mt-6 divide-y divide-border text-sm`}>
        {piece.versions.map((version) => (
          <VersionRow
            key={version.version}
            piece={piece}
            version={version}
            onMove={() => setMoving({ to: version.version })}
          />
        ))}
      </ul>
      {piece.live ? (
        <button
          type="button"
          className={`${button.base} ${button.danger} mt-6`}
          onClick={() => setMoving({ to: null })}
        >
          {s.withdraw}
        </button>
      ) : null}
      {moving ? (
        <MoveDialog
          piece={piece}
          to={moving.to}
          onClose={() => setMoving(null)}
          onDone={() => {
            setDone(
              moving.to === null ? moveDialogStrings.withdrawn : moveDialogStrings.done(moving.to),
            );
            setMoving(null);
          }}
        />
      ) : null}
    </>
  );
}

export function PieceVersions({ id }: { id: string }) {
  const piece = usePiece(id);
  if (piece.isError)
    return <ErrorWithRetry error={piece.error} onRetry={() => void piece.refetch()} />;
  return piece.data ? <Versions piece={piece.data} /> : <Loading />;
}
