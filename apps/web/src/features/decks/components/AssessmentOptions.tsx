// What the student chooses for an assessment: new cards a day, or the test's date and the days left for reviewing,
// which compute them, and which of the author's priorities are studied.

import { X } from 'lucide-react';
import {
  dateOfDay,
  DEFAULT_FINAL_REVIEW_DAYS,
  FINAL_REVIEW_OPTIONS,
  isExamDate,
  longDate,
  LONGEST_STATUS,
  switchKind,
} from '@qv/study';
import type { AssessmentView, StudyPlan } from '@qv/study';
import { roughToday } from '../../progress/queries';
import { Skeleton } from '../../../shared/ui/Loading';
import { Reserved } from '../../../shared/ui/Reserved';
import { card } from '../../../shared/ui/styles';
import { descendants } from '../../catalog/model/tree';
import type { DeckNode } from '../../catalog/model/tree';
import { useAssessmentOptions } from '../hooks/useAssessmentOptions';
import type { AssessmentOptionsState as Options } from '../hooks/useAssessmentOptions';
import { AssessmentSaveError } from './AssessmentSaveError';
import { FinalDaysChoice } from './FinalDaysChoice';
import { NewPerDayField } from './NewPerDayField';
import { PriorityChoice } from './PriorityChoice';
import { assessmentOptionsStrings as s } from './strings/AssessmentOptions.strings';

export function AssessmentOptions({
  node,
  plan,
  view,
  className = '',
}: {
  node: DeckNode;
  plan: StudyPlan | undefined;
  view: AssessmentView | null;
  className?: string;
}) {
  const o = useAssessmentOptions(node, plan, view);
  return (
    <section
      aria-label={s.assessment.label(node.label)}
      className={`${card} @container p-4 sm:p-6 ${className}`}
    >
      <div className="grid gap-4 @xl:grid-cols-[1fr_auto] @xl:gap-8">
        <NewPerDayField
          o={o}
          note={s.assessment.shared(node.label, switchKind(descendants(node)))}
        />
        <ExamDateField o={o} plan={plan} />
      </div>

      {o.showsDate ? <FinalReviewDays o={o} view={view} /> : null}

      <PriorityChoice
        node={node}
        chosen={o.priorities}
        seenOff={o.seenOff}
        onChange={(priorities) => o.save.mutate({ ...o.base, priorities })}
      />
      <AssessmentSaveError error={o.save.error} className="mt-3 text-sm" />
    </section>
  );
}

function ExamDateField({ o, plan }: { o: Options; plan: StudyPlan | undefined }) {
  const { suggested, date, dateText } = o;
  return (
    <div className="flex items-start justify-between gap-x-4 gap-y-2 max-@xl:flex-wrap max-@xl:border-t max-@xl:border-border max-@xl:pt-4">
      <div className="min-w-0">
        <label htmlFor={o.dateId} className="text-sm font-medium @xl:whitespace-nowrap">
          {s.assessment.examDate}
        </label>
        <p className="mt-0.5 text-meta text-muted">{s.assessment.examDateHelp}</p>
        {suggested ? (
          <button
            type="button"
            disabled={!plan}
            onClick={() => o.setDate(suggested)}
            className={`mt-1 text-left text-meta font-medium text-brand hover:underline ${date === suggested ? 'invisible' : ''}`}
          >
            {s.assessment.suggestion(longDate(suggested))}
          </button>
        ) : null}
      </div>
      <div className="flex flex-none items-center gap-1">
        <input
          id={o.dateId}
          type="date"
          disabled={!plan}
          min={dateOfDay(roughToday())}
          value={dateText}
          onChange={(e) => {
            o.setDateText(e.target.value);
            // While somebody types, the field goes through unfinished dates and years like 0020.
            if (isExamDate(e.target.value)) o.setDate(e.target.value);
          }}
          onBlur={() => {
            if (dateText === '') o.setDate(null);
            else if (!isExamDate(dateText)) o.setDateText(date);
          }}
          className="w-[9.5rem] rounded-lg border border-border bg-surface px-2 py-2 text-sm tabular-nums disabled:bg-surface-2 disabled:text-muted"
        />
        <button
          type="button"
          aria-label={s.assessment.removeDate}
          title={s.assessment.removeDate}
          onClick={() => o.setDate(null)}
          className={`rounded-md p-1.5 text-muted hover:bg-surface-2 hover:text-ink ${date ? '' : 'invisible'}`}
        >
          <X className="size-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

function FinalReviewDays({ o, view }: { o: Options; view: AssessmentView | null }) {
  return (
    <div className="mt-4 border-t border-border pt-4">
      <p id={`${o.dateId}-final`} className="text-sm font-medium">
        {s.assessment.finalDays}
      </p>
      <p className="mt-0.5 text-meta text-muted">{s.assessment.finalDaysHelp}</p>
      <div
        role="radiogroup"
        aria-labelledby={`${o.dateId}-final`}
        className="mt-2 grid grid-cols-3 gap-2"
      >
        {FINAL_REVIEW_OPTIONS.map(({ days, name }) => (
          <FinalDaysChoice
            key={days}
            days={days}
            name={name}
            option={view?.options.find((p) => p.finalDays === days) ?? null}
            checked={(o.stored?.finalReviewDays ?? DEFAULT_FINAL_REVIEW_DAYS) === days}
            disabled={!view}
            group={`${o.dateId}-radio`}
            onChoose={() => o.save.mutate({ ...o.base, finalReviewDays: days })}
          />
        ))}
      </div>
      <Reserved longest={LONGEST_STATUS} className="mt-3 text-sm text-muted">
        {view ? <p role="status">{view.status}</p> : <Skeleton className="h-5 w-3/4" />}
      </Reserved>
    </div>
  );
}
