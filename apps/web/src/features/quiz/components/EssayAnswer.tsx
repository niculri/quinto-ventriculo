// An essay question: what the student writes (optional) and «Ver pauta», then the model answer and the rubric by part,
// a switch for each criterion met, the points marked so far in a place kept from the start, and «Listo».
import { useId } from 'react';
import { essayScore } from '@qv/quiz';
import type { EssayDraft } from '@qv/quiz';
import type { EssayQuestion } from '@qv/schema/quiz';
import { button } from '../../../shared/ui/styles';
import { Switch } from '../../../shared/ui/Switch';
import { plainText } from '../model/cover';
import { rubricParts } from '../model/rubric';
import { essayAnswerStrings as s } from './strings/EssayAnswer.strings';
import { Html } from './Html';

/**
 * The box to write in and «Ver pauta». Once the rubric is shown the box stays, read only, with what was written to
 * compare, and «Ver pauta» keeps its place: nothing above the rubric moves.
 */
export function EssayDraftBox({
  draft,
  done,
  onWrite,
  onReveal,
}: {
  draft: EssayDraft;
  done: boolean;
  onWrite: (text: string) => void;
  onReveal: () => void;
}) {
  const id = useId();
  const shown = draft.revealed || done;
  return (
    <div className="abierta">
      <label className="rl" htmlFor={id}>
        {s.yours}
      </label>
      <textarea
        id={id}
        className="essay-text"
        placeholder={shown ? undefined : s.hint}
        readOnly={shown}
        rows={6}
        value={draft.text}
        onChange={(e) => onWrite(e.target.value)}
      />
      <button
        type="button"
        className={`${button.base} ${button.secondary} mt-3`}
        style={shown ? { visibility: 'hidden' } : undefined}
        aria-hidden={shown || undefined}
        tabIndex={shown ? -1 : undefined}
        disabled={shown}
        onClick={onReveal}
      >
        {s.reveal}
      </button>
    </div>
  );
}

export function EssayRubric({
  question,
  marked,
  done,
  onToggle,
  onConfirm,
}: {
  question: EssayQuestion;
  /** The criteria marked: the draft's until it is confirmed, the answer's after. */
  marked: readonly string[];
  done: boolean;
  onToggle: (id: string) => void;
  onConfirm: () => void;
}) {
  const { score } = essayScore(question, marked);
  return (
    <div>
      <div className="resp">
        <div className="rl">{s.model}</div>
        <Html html={question.answer} />
      </div>
      <div className="exp essay-rubric">
        <div className="rl">{s.rubric}</div>
        {rubricParts(question.criteria).map((p) => (
          <div key={p.part ?? ''} role="group" aria-label={p.part ? s.part(p.part) : s.rubric}>
            {p.part ? <div className="crit-part">{s.part(p.part)}</div> : null}
            {p.criteria.map(({ criterion: c, number }) => (
              <label key={c.id} className="crit relative isolate">
                <span className="crit-n" aria-hidden="true">
                  {number}
                </span>
                <Html className="crit-t" html={c.text} />
                <span className="crit-p">{s.points(c.points)}</span>
                <Switch
                  label={s.criterion(number, plainText(c.text))}
                  checked={marked.includes(c.id)}
                  disabled={done}
                  wholeRow
                  onChange={() => onToggle(c.id)}
                />
              </label>
            ))}
          </div>
        ))}
        <div className="crit-total">
          <span aria-live="polite">{s.marked(score, question.points)}</span>
          <button
            type="button"
            className={`${button.base} ${button.primary}`}
            style={done ? { visibility: 'hidden' } : undefined}
            aria-hidden={done || undefined}
            tabIndex={done ? -1 : undefined}
            disabled={done}
            onClick={onConfirm}
          >
            {s.done}
          </button>
        </div>
      </div>
    </div>
  );
}
