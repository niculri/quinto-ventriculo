// A test section's cover: tabs, the round saved halfway, the card to start a round with its choices, and the list.
import { pageTitle } from '../../../shared/ui/styles';
import { isResumable } from '@qv/quiz';
import type { Preferences, Round } from '@qv/quiz';
import type { QuizDetail, QuizSectionDetail, QuizSectionSummary } from '@qv/schema';
import { useDraftOnly } from '../../catalog/hooks/useDraftOnly';
import { useDraftQuestions } from '../hooks/useDraftQuestions';
import { useDiscardArm, useTabFocus } from '../hooks/useCoverState';
import { useQuizHistory } from '../hooks/useQuizData';
import type { Records } from '../model/selection';
import { DraftOnlyNotice } from '../../../shared/ui/DraftOnlyNotice';
import { coverStrings as s } from './strings/Cover.strings';
import { startFormStrings } from './strings/StartForm.strings';
import { Html } from './Html';
import { ResumeBanner } from './ResumeBanner';
import { SectionTabs } from './SectionTabs';
import { StartForm } from './StartForm';
import { TopicListing } from './TopicListing';

const TITLE = pageTitle;

function CoverTitle({ quiz, heading }: { quiz: QuizDetail; heading: string | null }) {
  const total = quiz.sections.reduce((t, section) => t + section.questionCount, 0);
  return (
    <>
      {quiz.kicker ? <Html as="p" className="kicker" html={quiz.kicker} /> : null}
      {heading ? (
        <h1 id="quiz-title" className={TITLE}>
          {heading}
        </h1>
      ) : quiz.heading ? (
        <Html as="h1" id="quiz-title" html={quiz.heading} className={TITLE} />
      ) : (
        <h1 id="quiz-title" className={TITLE}>
          {quiz.title}
        </h1>
      )}
      <p className="mt-1 text-[var(--muted)]">
        {s.cover.subtitle}
        {startFormStrings.questions(total)}
      </p>
    </>
  );
}

export function Cover({
  quiz,
  section,
  detail,
  records,
  stats,
  round,
  preferences,
  onChoose,
  onStart,
  onResume,
  onDiscard,
  onTab,
  focusTab = false,
  heading = null,
}: {
  quiz: QuizDetail;
  section: QuizSectionSummary;
  detail: QuizSectionDetail;
  records: Records;
  /** The test's statistics. */
  stats: string;
  round: Round | null;
  preferences: Preferences;
  onChoose: (p: Preferences) => void;
  onStart: (p: Preferences) => void;
  onResume: () => void;
  onDiscard: () => void;
  onTab: (sectionId: string) => void;
  focusTab?: boolean;
  heading?: string | null;
}) {
  // What only the draft has is looked at, not answered.
  const draftOnly = useDraftOnly(['quiz', quiz.id]);
  const draftQuestions = useDraftQuestions(quiz);
  const sections = quiz.sections;
  const active = sections.findIndex((x) => x.id === section.id);
  const history = useQuizHistory(quiz.id, section.id);
  const last = history.data?.rounds.find((r) => r.status === 'finished') ?? null;
  const { armed, setArmed } = useDiscardArm();
  const tabsRef = useTabFocus(focusTab, active);

  return (
    <section className="wrap wide portada" aria-labelledby="quiz-title">
      <CoverTitle quiz={quiz} heading={heading} />
      {sections.length > 1 ? (
        <SectionTabs sections={sections} active={section.id} tabsRef={tabsRef} onTab={onTab} />
      ) : null}
      {section.description ? (
        <Html as="p" className="mt-4 text-sm text-[var(--muted)]" html={section.description} />
      ) : null}
      {isResumable(round) ? (
        <ResumeBanner
          round={round}
          last={last}
          armed={armed}
          setArmed={setArmed}
          onResume={onResume}
          onDiscard={onDiscard}
        />
      ) : null}

      {draftOnly ? (
        <div className="mt-6">
          <DraftOnlyNotice kind="quiz" />
        </div>
      ) : (
        <>
          {draftQuestions > 0 ? (
            <div className="mt-6">
              <DraftOnlyNotice kind="questions" count={draftQuestions} />
            </div>
          ) : null}
          <StartForm
            section={section}
            detail={detail}
            preferences={preferences}
            records={records}
            replacing={isResumable(round)}
            stats={stats}
            onChoose={onChoose}
            onStart={onStart}
          />
        </>
      )}

      {section.notice ? <Html as="p" className="aviso" html={section.notice} /> : null}
      {section.listing?.items.length ? <TopicListing listing={section.listing} /> : null}
    </section>
  );
}
