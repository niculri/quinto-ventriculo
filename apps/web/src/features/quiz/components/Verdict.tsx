// A question's verdict, a live region that is always there (one that appears with its text is not always read), and
// «Reportar error» beside it.
import { Check, MessageSquareWarning, X } from 'lucide-react';
import { button } from '../../../shared/ui/styles';
import type { Verdict as VerdictInfo } from '../model/verdict';
import { verdictStrings as s } from './strings/Verdict.strings';

export function Verdict({
  verdict,
  onReport,
}: {
  verdict: VerdictInfo | null;
  onReport: (() => void) | undefined;
}) {
  return (
    <div className={verdict ? 'vfila' : undefined}>
      <div
        role="status"
        className={verdict ? `veredicto ${verdict.good ? 'bien' : 'mal'}` : undefined}
      >
        {verdict ? (
          <>
            <span className="vi" aria-hidden="true">
              {verdict.good ? (
                <Check className="size-4" strokeWidth={3} />
              ) : (
                <X className="size-4" strokeWidth={3} />
              )}
            </span>
            <span>{verdict.text}</span>
          </>
        ) : null}
      </div>
      {verdict && onReport ? (
        <button
          type="button"
          className={`qz-report ${button.base} ${button.ghost}`}
          onClick={onReport}
        >
          <MessageSquareWarning className="size-4" aria-hidden="true" />
          {` ${s.question.report}`}
        </button>
      ) : null}
    </div>
  );
}
