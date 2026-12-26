// «Por publicar»: what needs an answer, what is ready by course and assessment, and publishing some of it or all.
import { useState } from 'react';
import { Link } from 'react-router';
import type { WaitingPiece } from '@qv/schema/http';
import { paths } from '../../../../shared/lib/paths';
import { Skeleton } from '../../../../shared/ui/Loading';
import { ErrorWithRetry } from '../../../../shared/ui/Notice';
import { button, card } from '../../../../shared/ui/styles';
import { usePlaceNames, useWaitingPieces } from '../../hooks/usePieces';
import { groupPieces } from '../../model/pieces';
import { Done } from './Done';
import { PieceQuestions } from './PieceQuestions';
import { PublicationTabs } from './PublicationTabs';
import { PublishDialog } from './PublishDialog';
import { WaitingGroup } from './WaitingGroup';
import { waitingPiecesStrings } from './strings/WaitingPieces.strings';

const s = waitingPiecesStrings;

function ReadyPieces({ pieces, alone }: { pieces: WaitingPiece[]; alone: boolean }) {
  const { placeName } = usePlaceNames();
  const [chosen, setChosen] = useState<ReadonlySet<string>>(() => new Set());
  const [publishing, setPublishing] = useState<WaitingPiece[] | null>(null);
  const [done, setDone] = useState('');
  const picked = pieces.filter((p) => chosen.has(p.id));
  const target = picked.length ? picked : pieces;
  const choose = (ids: string[], on: boolean) => {
    const rest = [...chosen].filter((id) => !ids.includes(id));
    setChosen(new Set(on ? [...rest, ...ids] : rest));
  };
  return (
    <>
      {done ? (
        <Done>
          <span>{done}</span>
          <Link to={paths.adminReleaseHistory} className="font-semibold underline">
            {s.seeHistory}
          </Link>
        </Done>
      ) : null}
      {pieces.length ? (
        <section aria-labelledby="ready" className="mt-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="ready" className="text-base font-semibold">
              {s.ready}
            </h2>
            <button
              type="button"
              className={`${button.base} ${button.primary}`}
              onClick={() => setPublishing(target)}
            >
              {picked.length ? s.chosen(picked.length) : s.all(pieces.length)}
            </button>
          </div>
          {groupPieces(pieces, placeName).map((group) => (
            <WaitingGroup
              key={group.name}
              group={group}
              chosen={chosen}
              onChoose={choose}
              onPublish={(piece) => setPublishing([piece])}
            />
          ))}
        </section>
      ) : alone ? (
        <p className={`${card} mt-6 px-5 py-10 text-center text-sm text-muted`}>{s.empty}</p>
      ) : null}
      {publishing ? (
        <PublishDialog
          pieces={publishing}
          onClose={() => setPublishing(null)}
          onDone={() => {
            setDone(waitingPiecesStrings.published(publishing.length, publishing[0]!.title));
            setPublishing(null);
            setChosen(new Set());
          }}
        />
      ) : null}
    </>
  );
}

export function WaitingPieces() {
  const waiting = useWaitingPieces();
  return (
    <>
      <PublicationTabs />
      {waiting.isError ? (
        <ErrorWithRetry error={waiting.error} onRetry={() => void waiting.refetch()} />
      ) : !waiting.data ? (
        <Skeleton className="mt-6 h-64 w-full" />
      ) : (
        <>
          <PieceQuestions pieces={waiting.data.filter((p) => p.status === 'needs_answer')} />
          <ReadyPieces
            pieces={waiting.data.filter((p) => p.status === 'ready')}
            alone={!waiting.data.length}
          />
          <FailedPieces pieces={waiting.data.filter((p) => p.status === 'failed')} />
        </>
      )}
    </>
  );
}

function FailedPieces({ pieces }: { pieces: WaitingPiece[] }) {
  if (!pieces.length) return null;
  return (
    <section aria-labelledby="failed" className="mt-8">
      <h2 id="failed" className="text-base font-semibold">
        {s.failed}
      </h2>
      <ul className={`${card} mt-3 divide-y divide-border text-sm`}>
        {pieces.map((p) => (
          <li key={p.id} className="px-4 py-3.5 sm:px-5">
            <span className="font-semibold text-ink">{p.title}</span>
            <span className="mt-0.5 block break-words text-danger">{p.error}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
