// A deck's page from a course down (the course, an assessment, a week, a deck): its options, «Estudiar» with the
// load, its subdecks and the way to the final review.

import { Navigate } from 'react-router';
import { paths } from '../../../shared/lib/paths';
import { DraftOnlyNotice } from '../../../shared/ui/DraftOnlyNotice';
import { ErrorWithRetry } from '../../../shared/ui/Notice';
import { page } from '../../../shared/ui/styles';
import { PageCrumbs } from '../../catalog/components/AdminMarks';
import { useDraftOnly } from '../../catalog/hooks/useDraftOnly';
import { deckCrumbs } from '../../catalog/model/tree';
import type { CourseDeckNode } from '../../catalog/model/tree';
import { AssessmentOptions } from '../components/AssessmentOptions';
import { CourseOptions } from '../components/CourseOptions';
import { DeckHeader } from '../components/DeckHeader';
import { DeckStudyPanel } from '../components/DeckStudyPanel';
import { useDeckPage } from '../hooks/useDeckPage';

export function DeckPage({ node }: { node: CourseDeckNode }) {
  const { deck, plan, study, view, goTo } = useDeckPage(node);
  const draftOnly = useDraftOnly(['deck', node.id]);
  if (goTo) return <Navigate replace to={paths.deck(goTo)} />;
  const options = !draftOnly && (node.depth === 2 || node.depth === 3);

  return (
    <div className={page}>
      <PageCrumbs thing={['deck', node.id]} items={deckCrumbs(node)} />
      <DeckHeader node={node} />

      {draftOnly ? (
        <div className="mt-6">
          <DraftOnlyNotice kind="deck" />
        </div>
      ) : null}

      {/* On a wide screen the options of a course or an assessment are a panel on the right, beside its decks. */}
      <div
        className={`mt-6 grid gap-6 ${options ? 'xl:grid-cols-[minmax(0,1fr)_22rem] xl:items-start' : ''}`}
      >
        {options && node.depth === 3 ? (
          <AssessmentOptions
            node={node}
            plan={plan.data}
            view={view}
            className="xl:sticky xl:top-20 xl:col-start-2 xl:row-start-1"
          />
        ) : null}
        {!draftOnly && node.depth === 2 ? (
          <CourseOptions
            node={node}
            plan={plan.data}
            className="xl:sticky xl:top-20 xl:col-start-2 xl:row-start-1"
          />
        ) : null}
        {draftOnly ? null : deck.isError ? (
          <ErrorWithRetry error={deck.error} onRetry={() => void deck.refetch()} />
        ) : (
          <div className={options ? 'xl:col-start-1 xl:row-start-1' : ''}>
            <DeckStudyPanel node={node} study={study} view={view} />
          </div>
        )}
      </div>
    </div>
  );
}
