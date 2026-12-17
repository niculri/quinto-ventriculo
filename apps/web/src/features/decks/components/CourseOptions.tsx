// The box on top of a course's deck page: the new cards a day of each of its assessments, saved by assessment as on
// the assessment's own page, with the test's date only read (it is chosen there).

import { Link } from 'react-router';
import { longDate, switchKind } from '@qv/study';
import type { StudyPlan } from '@qv/study';
import { paths } from '../../../shared/lib/paths';
import { Skeleton } from '../../../shared/ui/Loading';
import { NumberField } from '../../../shared/ui/NumberField';
import { Reserved } from '../../../shared/ui/Reserved';
import { boxPad, card } from '../../../shared/ui/styles';
import { useAssessmentView } from '../../progress/queries';
import { useDraftOnly } from '../../catalog/hooks/useDraftOnly';
import { deckTitle, descendants, hasPage } from '../../catalog/model/tree';
import type { CourseDeckNode } from '../../catalog/model/tree';
import { useAssessmentOptions } from '../hooks/useAssessmentOptions';
import { MAX_NEW_PER_DAY } from '../model/assessmentOptions';
import { AssessmentSaveError } from './AssessmentSaveError';
import { courseOptionsStrings as s } from './strings/CourseOptions.strings';

export function CourseOptions({
  node,
  plan,
  className,
}: {
  node: CourseDeckNode;
  plan: StudyPlan | undefined;
  className?: string;
}) {
  const assessments = node.children.filter(hasPage);
  if (!assessments.length) return null;
  return (
    <section
      aria-label={s.label(deckTitle(node))}
      className={`${card} ${boxPad} ${className ?? ''}`}
    >
      <p className="text-sm font-medium">{s.newPerDay}</p>
      <p className="mt-0.5 text-meta text-muted">{s.help(switchKind(descendants(node)))}</p>
      <ul className="mt-3 divide-y divide-border">
        {assessments.map((a) => (
          <AssessmentRow key={a.id} node={a} plan={plan} />
        ))}
      </ul>
    </section>
  );
}

function AssessmentRow({ node, plan }: { node: CourseDeckNode; plan: StudyPlan | undefined }) {
  const view = useAssessmentView(node.id);
  const o = useAssessmentOptions(node, plan, view);
  const draftOnly = useDraftOnly(['deck', node.id]);
  const { kind, locked, shownNumber } = o.pace;
  const disabled = locked || draftOnly;
  const byDate = !!o.date && kind !== 'past';
  return (
    <li className="flex items-center justify-between gap-4 py-2.5">
      <div className="min-w-0">
        <Link to={paths.deck(node.ref)} className="text-sm font-medium hover:underline">
          {node.label}
        </Link>
        <Reserved longest={s.longestDate} className="mt-0.5 text-xs text-muted">
          {!plan ? (
            <Skeleton className="h-4 w-32" />
          ) : o.date ? (
            s.withDate(longDate(o.date), byDate)
          ) : (
            s.noDate
          )}
        </Reserved>
        <AssessmentSaveError error={o.save.error} className="mt-1 text-xs" />
      </div>
      <NumberField
        id={o.numberId}
        label={s.numberOf(node.label)}
        min={0}
        max={MAX_NEW_PER_DAY}
        disabled={disabled}
        placeholder="—"
        value={shownNumber}
        onChange={o.setText}
        onCommit={() => !disabled && o.commit()}
        onStep={(next) => o.commit(String(next))}
      />
    </li>
  );
}
