// The popup to publish a version of a piece, go back to an old one or take the piece off the site, which asks why.
import { useState } from 'react';
import type { PieceDetail, PieceVersion } from '@qv/schema/http';
import { usePublishPieces } from '../../hooks/usePieces';
import { warningsOf, wasBefore, failureOf } from '../../model/pieces';
import { refused } from '../../model/releases';
import { ConfirmDialog } from '../releases/ConfirmDialog';
import { moveDialogStrings } from './strings/MoveDialog.strings';
import { pieceVersionsStrings } from './strings/PieceVersions.strings';

const s = moveDialogStrings;

/** What is compared with the site is only the version that waits; of an old one, the rule. */
function notesOf({ kind, live, withdrawnReason }: PieceDetail, version: PieceVersion) {
  const known = { ...version, kind, withdrawnReason };
  if (version.base === live) return warningsOf(known);
  return [...warningsOf({ ...known, summary: null }), ...(s.progress[kind] ?? [])];
}

function textsOf(piece: PieceDetail, to: number | null) {
  if (to === null)
    return { title: s.withdrawTitle, text: s.withdrawText, confirm: s.withdrawConfirm };
  if (wasBefore(piece, to))
    return { title: s.goBackTitle(to), text: s.goBackText, confirm: s.goBackConfirm };
  return { title: s.publishTitle(to), text: s.publishText, confirm: pieceVersionsStrings.publish };
}

export function MoveDialog({
  piece,
  to,
  onClose,
  onDone,
}: {
  piece: PieceDetail;
  to: number | null;
  onClose: () => void;
  onDone: () => void;
}) {
  const publish = usePublishPieces();
  const [reason, setReason] = useState('');
  const { title, text, confirm } = textsOf(piece, to);
  const asksWhy = to === null || wasBefore(piece, to);
  const version = piece.versions.find((v) => v.version === to);
  const notes = version ? notesOf(piece, version) : [];
  const why = reason.trim();
  return (
    <ConfirmDialog
      open
      onOpenChange={onClose}
      title={title}
      confirm={confirm}
      busy={publish.isPending}
      busyLabel={s.busy}
      error={publish.isError ? failureOf(publish.error, [piece], s.failed) : null}
      confirmDisabled={refused(publish.error) || (to === null && !why)}
      onConfirm={() =>
        publish.mutate(
          { items: [{ id: piece.id, from: piece.live, to }], ...(why ? { reason: why } : {}) },
          { onSuccess: onDone },
        )
      }
      form={
        asksWhy ? (
          <label className="mt-4 block text-xs font-medium text-muted">
            {to === null ? s.reason : s.reasonIfAny}
            <input
              value={reason}
              maxLength={500}
              disabled={publish.isPending}
              onChange={(e) => setReason(e.target.value)}
              className="mt-1 w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm font-normal text-ink outline-none focus-visible:border-brand"
            />
          </label>
        ) : null
      }
    >
      <p>{text}</p>
      {notes.map((note) => (
        <p key={note} className="mt-2 text-warn">
          {note}
        </p>
      ))}
    </ConfirmDialog>
  );
}
