// «¿Es la misma tarjeta?»: a card that looks like a published one but came with another code, side by side.
import type { WaitingPiece } from '@qv/schema/http';
import { Link } from 'react-router';
import { paths } from '../../../../shared/lib/paths';
import { errorMessage } from '../../../../shared/ui/Notice';
import { boxPad, button, card } from '../../../../shared/ui/styles';
import { useAnswerPiece } from '../../hooks/usePieces';
import { BeforeAfter } from './BeforeAfter';
import { waitingPiecesStrings } from './strings/WaitingPieces.strings';

const s = waitingPiecesStrings;

function Question({
  piece,
  question,
}: {
  piece: WaitingPiece;
  question: WaitingPiece['questions'][number];
}) {
  const answer = useAnswerPiece(piece.id, piece.version);
  const { key, before, after } = question;
  return (
    <li className={`${boxPad} space-y-3.5`}>
      <p className="font-semibold">
        <Link to={paths.adminPiece(piece.id)} className="text-ink hover:underline">
          {piece.title}
        </Link>
      </p>
      <p className="text-base text-ink">{s.question}</p>
      <BeforeAfter
        change={{ key, code: after.code, change: 'changed', before, after }}
        labels={{
          before: [s.before, before.code].filter(Boolean).join(' · '),
          after: [s.after, after.code].filter(Boolean).join(' · '),
        }}
      />
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <button
          type="button"
          className={`${button.base} ${button.primary}`}
          disabled={answer.isPending}
          onClick={() => answer.mutate({ key, answer: 'same' })}
        >
          {s.same}
        </button>
        <button
          type="button"
          className={`${button.base} ${button.secondary}`}
          disabled={answer.isPending}
          onClick={() => answer.mutate({ key, answer: 'other' })}
        >
          {s.other}
        </button>
        <span className="text-muted">{s.help}</span>
      </div>
      {answer.isError ? (
        <p role="alert" className="text-danger">
          {errorMessage(answer.error)}
        </p>
      ) : null}
    </li>
  );
}

export function PieceQuestions({ pieces }: { pieces: WaitingPiece[] }) {
  if (!pieces.length) return null;
  return (
    <section aria-labelledby="asks" className="mt-6">
      <h2 id="asks" className="text-base font-semibold">
        {s.asks}
      </h2>
      <ul className={`${card} mt-3 divide-y divide-border text-sm`}>
        {pieces.flatMap((piece) =>
          piece.questions.map((q) => (
            <Question key={`${piece.id} ${q.key}`} piece={piece} question={q} />
          )),
        )}
      </ul>
    </section>
  );
}
