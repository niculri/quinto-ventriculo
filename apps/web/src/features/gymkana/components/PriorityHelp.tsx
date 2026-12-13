// What a station's priority means, folded under the gymkana's count: closed when the page loads, so it moves nothing.
import { Fragment } from 'react';
import { tapArea } from '../../../shared/ui/styles';
import { priorityHelpStrings as s } from './strings/PriorityHelp.strings';

const PRIORITIES = [1, 2, 3] as const;

export function PriorityHelp() {
  return (
    <details className="mt-1.5 text-sm text-muted">
      <summary className={`disclosure w-fit cursor-pointer select-none hover:text-ink ${tapArea}`}>
        {s.question}
      </summary>
      <dl className="mt-2 grid gap-x-3 gap-y-1.5 sm:grid-cols-[auto_1fr]">
        {PRIORITIES.map((p) => (
          <Fragment key={p}>
            <dt className="font-medium text-ink">{s.name(p)}</dt>
            <dd className="max-sm:mb-1">{s.meaning[p]}</dd>
          </Fragment>
        ))}
      </dl>
      <p className="mt-2">{s.order}</p>
    </details>
  );
}
