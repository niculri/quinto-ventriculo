// The gymkana's options in its «Modo Anki»: its assessment's new cards a day and priorities, the same setting the
// assessment's Anki page edits (where the test's date is chosen).
import { useId } from 'react';
import { Link } from 'react-router';
import { switchKind } from '@qv/study';
import { paths } from '../../../shared/lib/paths';
import { card } from '../../../shared/ui/styles';
import { useDraftOnly } from '../../catalog/hooks/useDraftOnly';
import { descendants } from '../../catalog/model/tree';
import type { CourseDeckNode } from '../../catalog/model/tree';
import { AssessmentSaveError } from '../../decks/components/AssessmentSaveError';
import { NewPerDayField } from '../../decks/components/NewPerDayField';
import { PriorityChoice } from '../../decks/components/PriorityChoice';
import { useAssessmentOptions } from '../../decks/hooks/useAssessmentOptions';
import { useAssessmentView, useStudyPlan } from '../../progress/queries';
import { gymkanaOptionsStrings as s } from './strings/GymkanaOptions.strings';

export function GymkanaOptions({ node }: { node: CourseDeckNode }) {
  // A gymkana hangs right under its assessment's deck, which has a page because it holds the gymkana's cards.
  const assessment = node.parent as CourseDeckNode;
  const plan = useStudyPlan();
  const view = useAssessmentView(assessment.id);
  const o = useAssessmentOptions(assessment, plan.data, view);
  const draftOnly = useDraftOnly(['deck', node.id]);
  const titleId = useId();
  if (draftOnly) return null;
  return (
    <section aria-labelledby={titleId} className={`${card} mt-4 p-4 sm:p-6`}>
      <h2 id={titleId} className="text-sm font-semibold">
        {s.title}
      </h2>
      <p className="mt-0.5 text-xs text-muted">
        {s.scope(assessment.label, switchKind(descendants(assessment)))}
        <Link to={paths.deck(assessment.ref)} className="font-medium text-brand hover:underline">
          {s.assessmentPage}
        </Link>
        {s.afterLink}
      </p>
      <div className="mt-4 border-t border-border pt-4">
        <NewPerDayField o={o} />
      </div>
      <PriorityChoice
        node={assessment}
        chosen={o.priorities}
        seenOff={o.seenOff}
        onChange={(priorities) => o.save.mutate({ ...o.base, priorities })}
      />
      <AssessmentSaveError error={o.save.error} className="mt-3 text-sm" />
    </section>
  );
}
