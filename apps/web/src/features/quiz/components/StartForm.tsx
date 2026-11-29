// The card to start a round: «Comenzar» with how many questions it takes and «Estadísticas» beside it, how many,
// which ones and the time, the mixes, a line, and the questions to choose from.
import { Link } from 'react-router';
import { ChartColumn, Play } from 'lucide-react';
import type { Preferences } from '@qv/quiz';
import type { QuizSectionDetail, QuizSectionSummary } from '@qv/schema';
import { Reserved } from '../../../shared/ui/Reserved';
import { button, card } from '../../../shared/ui/styles';
import { chosenIds, countable } from '../model/selection';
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
  stats,
  onChoose,
  onStart,
}: {
  section: QuizSectionSummary;
  detail: QuizSectionDetail;
  preferences: Preferences;
  records: Records;
  /** The test's statistics. */
  stats: string;
  onChoose: (p: Preferences) => void;
  onStart: (p: Preferences) => void;
}) {
  const passing = countable(preferences, records)
    ? chosenIds(detail, preferences, records).length
    : null;
  const total = section.questionCount;
  return (
    <form
      className={`${card} mt-4 p-4 sm:p-6`}
      onSubmit={(e) => {
        e.preventDefault();
        onStart(preferences);
      }}
    >
      <div className="flex flex-wrap items-center gap-4">
        <button
          type="submit"
          disabled={!passing}
          className={`${button.base} ${button.primary} flex-1 py-3 text-base disabled:opacity-50 sm:flex-none sm:px-10`}
        >
          <Play className="size-4" aria-hidden="true" />
          {` ${s.cover.start}`}
        </button>
        <Reserved
          className="font-medium max-sm:order-2 max-sm:basis-full"
          longest={[s.cover.chosenOf(total, total), s.cover.none, s.cover.unknown]}
        >
          {chosenLine(preferences, passing)}
        </Reserved>
        {/* On a phone beside «Comenzar», above how many were chosen; from `sm` at the end of the row. */}
        <Link to={stats} className={`${button.base} ${button.secondary} max-sm:order-1 sm:ml-auto`}>
          <ChartColumn className="size-4" aria-hidden="true" />
          {` ${s.cover.stats}`}
        </Link>
      </div>

      <RoundOptions preferences={preferences} onChoose={onChoose} />
      <ModeSwitches preferences={preferences} hasChoices={section.hasChoices} onChoose={onChoose} />

      {hasFilters(section) ? (
        <>
          <hr className="-mx-4 my-6 border-border sm:-mx-6" />
          <QuestionFilters
            section={section}
            detail={detail}
            preferences={preferences}
            records={records}
            onChoose={onChoose}
          />
        </>
      ) : null}
    </form>
  );
}
