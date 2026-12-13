// The verdict of a station: right or wrong (and why), what was written, the name, and the button to turn it around.
import { Check, X } from 'lucide-react';
import type { CaResult } from '@qv/gymkana';
import { button } from '../../../shared/ui/styles';
import { RIGHT, WRONG } from '../model/verdict';
import { caVerdictStrings as s } from './strings/CaVerdict.strings';

const ICON = { className: 'size-4 flex-none', strokeWidth: 2.5, 'aria-hidden': true } as const;

function title(r: CaResult): string {
  if (r.correct) return r.manual || r.score >= 1 ? s.right : s.rightTypo;
  return r.timedOut && !r.manual ? s.timedOut : s.wrong;
}

export function CaVerdict({
  result,
  name,
  onToggle,
}: {
  result: CaResult;
  name: string;
  onToggle: () => void;
}) {
  const written = result.text.trim();
  return (
    <div className="min-w-0 flex-1 text-sm" role="status">
      <p className={`flex items-center gap-1 font-semibold ${result.correct ? RIGHT : WRONG}`}>
        {result.correct ? <Check {...ICON} /> : <X {...ICON} />}
        {title(result)}
        {result.manual ? s.mine : ''}
      </p>
      {!result.correct && result.kinds ? (
        // One line, as the others: the box under the card does not grow (on a phone, the station's kind still shows).
        <p className="mt-0.5 truncate" title={s.missingKind(result.kinds)}>
          {s.missingKind(result.kinds)}
        </p>
      ) : null}
      <p className="mt-0.5 truncate text-muted">
        {s.wrote}
        {written ? result.correct ? written : <del>{written}</del> : <i>{s.nothing}</i>}
      </p>
      <p className="mt-0.5 truncate">
        {s.answerIs}
        <b>{name}</b>
      </p>
      <button
        type="button"
        onClick={onToggle}
        className={`${button.base} ${button.ghost} -ml-2.5 mt-1`}
      >
        {result.correct ? s.countWrong : s.countRight}
      </button>
    </div>
  );
}
