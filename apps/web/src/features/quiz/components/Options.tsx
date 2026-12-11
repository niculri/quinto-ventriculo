// A question's alternatives in their order on screen: before answering, buttons; after, the right, the chosen and the
// rest dimmed.
import { useRef, useState } from 'react';
import type { PointerEvent } from 'react';
import { LETTERS } from '@qv/quiz';
import type { QuizQuestion } from '@qv/schema';
import { optionsStrings as s } from './strings/Options.strings';
import { Html } from './Html';

type Choice = Extract<QuizQuestion, { kind: 'choice' }>;

const stateOf = (q: Choice, i: number, chosen: number | null | undefined, done: boolean) =>
  !done ? '' : i === q.correct ? 'buena' : i === chosen ? 'mala' : 'tenue';

/**
 * Whether the pointer has moved over the alternatives. A question that appears under a still mouse (after «Comenzar»,
 * «Siguiente» or «Saltar») gets :hover on the alternative under it, which looks like a hint. Safari sends a move
 * without moving when the page scrolls, so the first move only says where the pointer is.
 */
function usePointerMoved() {
  const [moved, setMoved] = useState(false);
  const firstAtRef = useRef<string | null>(null);
  const onPointerMove = (e: PointerEvent<HTMLElement>) => {
    if (moved) return;
    const at = `${String(e.clientX)},${String(e.clientY)}`;
    if (firstAtRef.current === null) firstAtRef.current = at;
    else if (firstAtRef.current !== at) setMoved(true);
  };
  return { moved, onPointerMove };
}

export function Options({
  question,
  order,
  done,
  chosen,
  onAnswer,
}: {
  question: Choice;
  order: number[];
  done: boolean;
  chosen: number | null | undefined;
  onAnswer: (original: number) => void;
}) {
  const pointer = usePointerMoved();
  return (
    <ul
      className={pointer.moved ? 'opts puntero' : 'opts'}
      aria-label={s.question.options}
      onPointerMove={pointer.onPointerMove}
    >
      {order.map((i, k) => {
        const state = stateOf(question, i, chosen, done);
        return (
          <li key={i}>
            <button
              type="button"
              className={`opt ${state}`}
              disabled={done}
              onClick={() => onAnswer(i)}
              aria-pressed={done ? i === chosen : undefined}
            >
              <span className="lt">{LETTERS[k]}</span>
              <Html className="otx" html={question.options[i]!} />
              {state === 'buena' ? (
                <span className="sr-only">
                  {i === chosen ? s.question.yoursRight : s.question.theRight}
                </span>
              ) : state === 'mala' ? (
                <span className="sr-only">{s.question.yoursWrong}</span>
              ) : null}
            </button>
          </li>
        );
      })}
    </ul>
  );
}
