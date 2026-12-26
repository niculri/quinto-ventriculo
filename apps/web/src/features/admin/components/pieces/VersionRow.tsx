// A version of a piece: how it changed, when it was uploaded and published, its changes one by one and publishing it.
import { useState } from 'react';
import type { PieceDetail, PieceVersion } from '@qv/schema/http';
import { formatDateTime } from '../../../../shared/lib/dates';
import { Badge } from '../../../../shared/ui/Badge';
import type { BadgeTone } from '../../../../shared/ui/Badge';
import { boxPad, button } from '../../../../shared/ui/styles';
import { changeText, wasBefore } from '../../model/pieces';
import { VersionChanges } from './VersionChanges';
import { historyListStrings } from './strings/HistoryList.strings';
import { pieceVersionsStrings } from './strings/PieceVersions.strings';

const s = pieceVersionsStrings;

/** The last time it was put on the site; the upload for one that never was. */
function whenOf({ published, uploadedAt, uploadedBy }: PieceVersion): string {
  const [last] = published;
  if (!last) return s.uploaded(formatDateTime(uploadedAt), uploadedBy);
  const said = last.action === 'withdraw' ? s.withdrawn : s.published;
  return said(formatDateTime(last.at));
}

function stateOf(piece: PieceDetail, v: PieceVersion): { tone: BadgeTone; text: string } | null {
  if (v.version === piece.live) return { tone: 'ok', text: s.states.live };
  if (v.version !== piece.versions[0]!.version || v.published.length) return null;
  if (v.status === 'needs_answer') return { tone: 'warn', text: s.states.asks };
  if (v.status === 'failed') return { tone: 'danger', text: s.states.failed };
  return { tone: 'warn', text: s.states.waiting };
}

export function VersionRow({
  piece,
  version: v,
  onMove,
}: {
  piece: PieceDetail;
  version: PieceVersion;
  onMove: () => void;
}) {
  const [open, setOpen] = useState(false);
  const state = stateOf(piece, v);
  const label = historyListStrings.version(v.version);
  return (
    <li className={boxPad} aria-label={label}>
      <div className="flex flex-wrap items-start gap-x-3.5 gap-y-2">
        <h2 className="w-22 flex-none font-semibold">{label}</h2>
        <div className="min-w-0 flex-[1_1_16rem] space-y-0.5">
          <p className="text-ink">{changeText(piece.kind, v.summary, v.base === null)}</p>
          <p className="break-words text-muted">{whenOf(v)}</p>
          {v.error ? <p className="break-words text-danger">{v.error}</p> : null}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {state ? <Badge tone={state.tone}>{state.text}</Badge> : null}
          <button
            type="button"
            className={`${button.base} ${button.small}`}
            aria-expanded={open}
            onClick={() => setOpen(!open)}
          >
            {open ? s.hide : s.see}
          </button>
          {v.version !== piece.live && v.status === 'ready' ? (
            <button type="button" className={`${button.base} ${button.small}`} onClick={onMove}>
              {wasBefore(piece, v.version) ? s.goBack : s.publish}
            </button>
          ) : null}
        </div>
      </div>
      {open ? <VersionChanges id={piece.id} version={v.version} /> : null}
    </li>
  );
}
