// The pieces of an assessment that are ready: each one with how it changes, chosen one by one or all together.
import { Link } from 'react-router';
import type { WaitingPiece } from '@qv/schema/http';
import { paths } from '../../../../shared/lib/paths';
import { button, card } from '../../../../shared/ui/styles';
import { changeText, warningsOf } from '../../model/pieces';
import type { PieceGroup } from '../../model/pieces';
import { piecesStrings } from '../../model/strings/pieces.strings';
import { waitingPiecesStrings } from './strings/WaitingPieces.strings';

const s = waitingPiecesStrings;
const box = 'size-[1.125rem] flex-none cursor-pointer accent-brand';

interface Choice {
  chosen: ReadonlySet<string>;
  onChoose: (ids: string[], on: boolean) => void;
  onPublish: (piece: WaitingPiece) => void;
}

export function WaitingGroup({ group, ...choice }: { group: PieceGroup } & Choice) {
  const ids = group.pieces.map((p) => p.id);
  return (
    <div className={`${card} mt-3 overflow-hidden text-sm`}>
      <label className="flex cursor-pointer items-center gap-3.5 bg-surface-2 px-4 py-3 font-semibold text-ink sm:px-5">
        <input
          type="checkbox"
          className={box}
          checked={ids.every((id) => choice.chosen.has(id))}
          onChange={(e) => choice.onChoose(ids, e.target.checked)}
        />
        {group.name}
      </label>
      <ul className="divide-y divide-border border-t border-border">
        {group.pieces.map((piece) => (
          <WaitingRow key={piece.id} piece={piece} {...choice} />
        ))}
      </ul>
    </div>
  );
}

function WaitingRow({ piece, chosen, onChoose, onPublish }: { piece: WaitingPiece } & Choice) {
  // An article and its deck may have the same title.
  const name = `${piece.title} (${piecesStrings.kind[piece.kind]})`;
  return (
    <li className="flex flex-wrap items-start gap-x-3.5 gap-y-2 px-4 py-3.5 sm:px-5">
      <input
        type="checkbox"
        className={`${box} mt-px`}
        aria-label={s.choose(name)}
        checked={chosen.has(piece.id)}
        onChange={(e) => onChoose([piece.id], e.target.checked)}
      />
      <span className="w-17 flex-none text-xs leading-5 font-medium text-muted">
        {piecesStrings.kind[piece.kind]}
      </span>
      <div className="min-w-0 flex-[1_1_16rem] space-y-0.5">
        <Link
          to={paths.adminPiece(piece.id)}
          className="font-semibold break-words text-ink hover:underline"
        >
          {piece.title}
        </Link>
        <p className="text-muted">
          {changeText(piece.kind, piece.summary, piece.summary !== null && piece.live === null)}
        </p>
        {warningsOf(piece).map((w) => (
          <p key={w} className="text-warn">
            {w}
          </p>
        ))}
      </div>
      <button
        type="button"
        className={`${button.base} ${button.small}`}
        aria-label={`${s.publish} ${name}`}
        onClick={() => onPublish(piece)}
      >
        {s.publish}
      </button>
    </li>
  );
}
