// The gymkana's options in its «Modo Anki»: its assessment's new cards a day and priorities, the same setting the
// assessment's Anki page edits (where the test's date is chosen), and the regions and sources its new cards come from.
import { useId } from 'react';
import { Link } from 'react-router';
import { chosenOf, defaultPriorities, switchKind } from '@qv/study';
import { paths } from '../../../shared/lib/paths';
import { boxPad, card } from '../../../shared/ui/styles';
import { useDraftOnly } from '../../catalog/hooks/useDraftOnly';
import { descendants } from '../../catalog/model/tree';
import type { CourseDeckNode } from '../../catalog/model/tree';
import { AssessmentSaveError } from '../../decks/components/AssessmentSaveError';
import { NewPerDayField } from '../../decks/components/NewPerDayField';
import { PriorityChoice } from '../../decks/components/PriorityChoice';
import { useAssessmentOptions } from '../../decks/hooks/useAssessmentOptions';
import { useAssessmentView, useStudyPlan } from '../../progress/queries';
import type { AssessmentOptionsState } from '../../decks/hooks/useAssessmentOptions';
import type { GymkanaStations } from '../model/stations';
import { PlaceFilters } from './PlaceFilters';
import { gymkanaOptionsStrings as s } from './strings/GymkanaOptions.strings';

export function GymkanaOptions({ node, data }: { node: CourseDeckNode; data: GymkanaStations }) {
  // A gymkana hangs right under its assessment's deck, which has a page because it holds the gymkana's cards.
  const assessment = node.parent as CourseDeckNode;
  const plan = useStudyPlan();
  const view = useAssessmentView(assessment.id);
  const o = useAssessmentOptions(assessment, plan.data, view);
  const draftOnly = useDraftOnly(['deck', node.id]);
  const titleId = useId();
  if (draftOnly) return null;
  return (
    <section aria-labelledby={titleId} className={`${card} mt-4 ${boxPad}`}>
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
      <Places data={data} o={o} loading={!plan.data} cards={assessment.priorityCards} />
      <AssessmentSaveError error={o.save.error} className="mt-3 text-sm" />
    </section>
  );
}

/**
 * The regions and sources the new cards come from: saved ones that no longer exist do not count, and none left (or
 * none saved) is every one, as @qv/study takes them; the last one on cannot be turned off. Every one on is saved as
 * none, so that one added later comes on too.
 */
function Places({
  data,
  o,
  loading,
  cards,
}: {
  data: GymkanaStations;
  o: AssessmentOptionsState;
  loading: boolean;
  cards: CourseDeckNode['priorityCards'];
}) {
  const regions = data.places.regions.map((r) => r.tag);
  const sources = data.places.sources.map((x) => x.label);
  if (!regions.length && sources.length < 2) return null;
  const shown = (saved: string[] | undefined, existing: string[]) => {
    const kept = chosenOf(saved, new Set(existing));
    return kept ? existing.filter((x) => kept.has(x)) : existing;
  };
  const saved = (next: string[], existing: string[]) =>
    existing.every((x) => next.includes(x)) ? [] : next;
  const filter = {
    regions: shown(o.stored?.regions, regions),
    sources: shown(o.stored?.sources, sources),
    priorities: [...(o.priorities ?? defaultPriorities(cards))],
  };
  return (
    <div className="mt-4 border-t border-border pt-4">
      <p className="text-xs text-muted">{s.placesHelp}</p>
      <PlaceFilters
        data={data}
        filter={filter}
        countLabel={s.cards}
        keepOne
        disabled={loading}
        first="mt-3"
        onChange={(f) =>
          o.save.mutate({
            ...o.base,
            ...(f.regions ? { regions: saved(f.regions, regions) } : {}),
            ...(f.sources ? { sources: saved(f.sources, sources) } : {}),
          })
        }
      />
    </div>
  );
}
