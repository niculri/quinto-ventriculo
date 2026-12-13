// One wrong answer in the results: the question, the answer given and the right one with their reasons (an essay's
// points and its model answer), and «Reportar error».
import { MessageSquareWarning } from 'lucide-react';
import { button } from '../../../shared/ui/styles';
import type { QuestionEntry } from '../model/entries';
import { wrongAnswerStrings as s } from './strings/WrongAnswer.strings';
import { verdictOf } from '../model/verdict';
import { verdictStrings } from './strings/Verdict.strings';
import { Html } from './Html';
import { TextWithStatements } from './TextWithStatements';

export function WrongAnswer({
  entry: e,
  chosen,
  score,
  onReport,
}: {
  entry: QuestionEntry;
  chosen: number | null;
  /** An essay's points. */
  score?: number | undefined;
  onReport: (entry: QuestionEntry) => void;
}) {
  const q = e.question;
  const why = (i: number) =>
    q.kind === 'choice' && q.optionExplanations?.[i] ? (
      <Html className="fexp" html={q.optionExplanations[i]} />
    ) : null;
  return (
    <div className="fallo">
      <div className="fl">
        <span>
          <Html html={e.group.name} />
          {s.results.question}
          {e.number}
        </span>
        <button
          type="button"
          className={`qz-report ${button.base} ${button.ghost}`}
          onClick={() => onReport(e)}
        >
          <MessageSquareWarning className="size-4" aria-hidden="true" />
          {` ${verdictStrings.question.report}`}
        </button>
      </div>
      <div className="fq">
        {q.context ? <TextWithStatements as="p" className="fctx" html={q.context} /> : null}
        <TextWithStatements as="div" className="fpr" html={q.prompt} />
      </div>
      <dl>
        {q.kind === 'choice' ? (
          <>
            <dt>{s.results.yours}</dt>
            <dd className="cm">
              {chosen === null ? (
                s.results.timedOut
              ) : (
                <>
                  <Html html={q.options[chosen]!} />
                  {why(chosen)}
                </>
              )}
            </dd>
            <dt>{s.results.correct}</dt>
            <dd className="cb">
              <Html html={q.options[q.correct]!} />
              {why(q.correct)}
            </dd>
          </>
        ) : q.kind === 'essay' ? (
          <>
            <dt>{s.results.score}</dt>
            <dd className="cm">{verdictOf(q, { correct: false, score: score ?? 0 }, [])!.text}</dd>
            <dt>{s.results.model}</dt>
            <Html as="dd" className="cb" html={q.answer} />
          </>
        ) : (
          <>
            <dt>{s.results.answer}</dt>
            <Html as="dd" className="cb" html={q.answer} />
          </>
        )}
      </dl>
      {q.explanation ? (
        <div className="fx">
          <Html html={q.explanation} />
        </div>
      ) : null}
    </div>
  );
}
