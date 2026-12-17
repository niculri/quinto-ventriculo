// Starting a round: a card with «Comenzar» (or «Empezar otra»), how many it takes, «Estadísticas» and the round's options,
// and a card with the questions to choose from; on a wide screen the first is a panel on the right that stays in sight.
import { Link } from 'react-router';
import { ChartColumn, Play } from 'lucide-react';
import type { Preferences } from '@qv/quiz';
import type { QuizSectionDetail, QuizSectionSummary } from '@qv/schema';
import { Reserved } from '../../../shared/ui/Reserved';
import { boxPad, button, card } from '../../../shared/ui/styles';
import { chosenIds, countable, essayShare, mixedKinds } from '../model/selection';
import type { Records } from '../model/selection';
import { startFormStrings as s } from './strings/StartForm.strings';
import { ModeSwitches } from './ModeSwitches';
import { QuestionFilters, hasFilters } from './QuestionFilters';
import { RoundOptions } from './RoundOptions';

/** How many questions the round would take of how many pass, or why it cannot start. */
function chosenLine(p: Preferences, passing: number | null): string {
  if (passing === null) return s.cover.unknown;
  if (!passing) return s.cover.none;
  return p.count && p.count < passing
    ? s.cover.chosenOf(p.count, passing)
    : s.cover.chosen(passing);
}

export function StartForm({
  section,
  detail,
  preferences,
  records,
  replacing,
  stats,
  onChoose,
  onStart,
}: {
  section: QuizSectionSummary;
  detail: QuizSectionDetail;
  preferences: Preferences;
  records: Records;
  /** A round halfway that a new one would replace. */
  replacing: boolean;
  /** The test's statistics. */
  stats: string;
  onChoose: (p: Preferences) => void;
  onStart: (p: Preferences) => void;
}) {
  const passing = countable(preferences, records)
    ? chosenIds(detail, preferences, records).length
    : null;
  const total = section.questionCount;
  const filters = hasFilters(section);
  return (
    <form
      className={`mt-4 grid gap-4 ${filters ? 'xl:grid-cols-[minmax(0,1fr)_22rem] xl:items-start' : ''}`}
      onSubmit={(e) => {
        e.preventDefault();
        onStart(preferences);
      }}
    >
      <div
        className={`${card} @container p-4 sm:p-6 ${filters ? 'xl:sticky xl:top-20 xl:col-start-2 xl:row-start-1' : ''}`}
      >
        <div className="flex flex-wrap items-center gap-4">
          <button
            type="submit"
            disabled={!passing}
            className={`${button.base} ${button.primary} flex-1 @xl:flex-none @xl:px-10`}
          >
            <Play className="size-4" aria-hidden="true" />
            {` ${replacing ? s.cover.startOther : s.cover.start}`}
          </button>
          <div className="font-medium max-@xl:order-2 max-@xl:basis-full">
            <Reserved longest={[s.cover.chosenOf(total, total), s.cover.none, s.cover.unknown]}>
              {chosenLine(preferences, passing)}
            </Reserved>
            {replacing ? (
              <span className="block text-sm font-normal text-muted">{s.cover.replaces}</span>
            ) : null}
          </div>
          {/* In a narrow card beside «Comenzar», above how many were chosen; in a wide one, at the end of the row. */}
          <Link
            to={stats}
            className={`${button.base} ${button.secondary} max-@xl:order-1 @xl:ml-auto`}
          >
            <ChartColumn className="size-4" aria-hidden="true" />
            {` ${s.cover.stats}`}
          </Link>
        </div>

        <RoundOptions
          preferences={preferences}
          kinds={mixedKinds(detail)}
          essays={essayShare(detail)}
          onChoose={onChoose}
        />
        <ModeSwitches
          preferences={preferences}
          hasChoices={section.hasChoices}
          onChoose={onChoose}
        />
      </div>

      {filters ? (
        <div className={`${card} ${boxPad} xl:col-start-1 xl:row-start-1`}>
          <QuestionFilters
            section={section}
            detail={detail}
            preferences={preferences}
            records={records}
            onChoose={onChoose}
          />
        </div>
      ) : null}
    </form>
  );
}
