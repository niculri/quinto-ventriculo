// A short-answer question: «Mostrar respuesta», then the answer and, until answered, whether one knew it.
import { shortAnswerStrings as s } from './strings/ShortAnswer.strings';
import { Html } from './Html';

/** Once the answer is shown it keeps its place, so the footer and the answer under it do not go up. */
export function RevealButton({ shown, onReveal }: { shown: boolean; onReveal: () => void }) {
  return (
    <div className="abierta">
      <button
        type="button"
        className="btn2"
        style={shown ? { visibility: 'hidden' } : undefined}
        aria-hidden={shown || undefined}
        tabIndex={shown ? -1 : undefined}
        disabled={shown}
        onClick={onReveal}
      >
        {s.question.reveal}
      </button>
    </div>
  );
}

export function ShortAnswer({
  answer,
  done,
  onSelfAssess,
}: {
  answer: string;
  done: boolean;
  onSelfAssess: (knewIt: boolean) => void;
}) {
  return (
    <div>
      <div className="resp">
        <div className="rl">{s.question.answer}</div>
        <Html html={answer} />
      </div>
      {!done ? (
        <div className="autoev">
          <button type="button" className="bsi" onClick={() => onSelfAssess(true)}>
            {s.question.knewIt}
          </button>
          <button type="button" className="bno" onClick={() => onSelfAssess(false)}>
            {s.question.didNot}
          </button>
        </div>
      ) : null}
    </div>
  );
}
