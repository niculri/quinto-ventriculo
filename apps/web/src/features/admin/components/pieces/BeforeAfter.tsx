// The two sides of a change, beside each other where they fit: what goes away is marked in one and what is new in the
// other, with their images.
import type { PieceChange } from '@qv/schema/http';
import { keyed } from '../../../../shared/lib/keyed';
import { looksTheSame, sidesOf } from '../../model/pieces';
import type { ChangeSide } from '../../model/pieces';
import { pieceVersionsStrings } from './strings/PieceVersions.strings';

const s = pieceVersionsStrings;
const MARK = {
  same: '',
  del: 'bg-state-learn/10 text-state-learn',
  add: 'bg-state-review/10 text-state-review',
} as const;

function Side({ label, side }: { label: string; side: ChangeSide }) {
  return (
    <div className="min-w-0 rounded-lg border border-border px-3.5 py-3">
      <p className="mb-1 text-xs font-semibold text-muted">{label}</p>
      <p className="break-words whitespace-pre-wrap text-ink">
        {keyed(side.parts, (p) => p.text).map(({ key, item }) => (
          <span key={key} className={MARK[item.op]}>
            {item.text}
          </span>
        ))}
      </p>
      {side.images.map((src) => (
        <img key={src} src={src} alt={s.image} className="mt-2 max-h-48 max-w-full rounded" />
      ))}
    </div>
  );
}

export function BeforeAfter({
  change,
  labels = { before: s.before, after: s.after },
}: {
  change: PieceChange;
  labels?: { before: string; after: string };
}) {
  const sides = sidesOf(change);
  const { before, after } = sides;
  if (looksTheSame(sides)) return <p className="text-muted">{s.notShown}</p>;
  return (
    <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,16rem),1fr))] gap-3">
      {before ? <Side label={labels.before} side={before} /> : null}
      {after ? <Side label={labels.after} side={after} /> : null}
    </div>
  );
}
