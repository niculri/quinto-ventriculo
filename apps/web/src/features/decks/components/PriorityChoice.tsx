// Which of the author's priorities the student studies in an assessment: a switch for each one it has cards of; the
// last one on cannot be turned off. Content with one priority, on, does not show it.
import { defaultPriorities, PRIORITIES } from '@qv/study';
import type { Priority } from '@qv/schema/user';
import { Reserved } from '../../../shared/ui/Reserved';
import { Switch } from '../../../shared/ui/Switch';
import type { DeckNode } from '../../catalog/model/tree';
import { priorityChoiceStrings as s } from './strings/PriorityChoice.strings';

export function PriorityChoice({
  node,
  chosen,
  seenOff,
  onChange,
}: {
  node: DeckNode;
  /** Null while the plan loads. */
  chosen: readonly Priority[] | null;
  /**
   * Priority 3 was studied while it came by default (an assessment of only 3) and, not chosen, no longer comes. It
   * arrives after the rest (it needs the progress), so it takes the help's place, which is as long: nothing moves.
   */
  seenOff: boolean;
  onChange: (chosen: Priority[]) => void;
}) {
  if (!node.priorityCards) return null;
  const [p1, p2, p3] = node.priorityCards;
  const cards = { 1: p1, 2: p2, 3: p3 };
  const shown = chosen ?? defaultPriorities(node.priorityCards);
  // A priority without cards would be a switch that changes nothing, and the only one on could be it.
  const offered = PRIORITIES.filter((p) => cards[p] > 0);
  const onCount = offered.filter((p) => shown.includes(p)).length;
  if (offered.length < 2 && onCount === offered.length) return null;
  return (
    <fieldset className="mt-4 border-t border-border pt-4">
      <legend className="float-left w-full text-sm font-medium">{s.title}</legend>
      <Reserved longest={[s.help, s.seenOff]} className="clear-both mt-0.5 text-meta">
        {seenOff && p3 > 0 ? (
          <p role="status" className="text-state-learn">
            {s.seenOff}
          </p>
        ) : (
          <p className="text-muted">{s.help}</p>
        )}
      </Reserved>
      <ul className="mt-1 divide-y divide-border text-sm">
        {offered.map((p) => {
          const on = shown.includes(p);
          const last = on && onCount === 1;
          return (
            <li key={p} className="relative isolate flex items-center gap-4 py-2.5">
              <span className="min-w-0 flex-1">
                {s.name(p)}
                <span className="block text-meta text-muted">{s.hint[p]}</span>
              </span>
              <span className="flex-none text-muted tabular-nums">{s.cards(cards[p])}</span>
              <Switch
                label={s.name(p)}
                checked={on}
                disabled={!chosen || last}
                wholeRow
                onChange={(next) => {
                  onChange(PRIORITIES.filter((x) => (x === p ? next : shown.includes(x))));
                }}
              />
            </li>
          );
        })}
      </ul>
    </fieldset>
  );
}
