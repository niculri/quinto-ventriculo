// A test section's screen: the cover, a question with its bar, or the results, with their popups and the save warning.
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { score } from '@qv/quiz';
import type { Round } from '@qv/quiz';
import type { QuizDetail, QuizSectionDetail, QuizSectionSummary } from '@qv/schema';
import { button } from '../../../shared/ui/styles';
import { paths } from '../../../shared/lib/paths';
import type { CourseRef } from '../../../shared/lib/paths';
import { backLabel } from '../../../shared/ui/BackButton';
import { ImageViewer } from '../../../shared/ui/ImageViewer';
import { StatusToast } from '../../../shared/ui/Toast';
import { quizScreenStrings as s } from './strings/QuizScreen.strings';
import { sharedStrings } from '../../../shared/strings/shared.strings';
import { ReportDialog } from '../../reports/components/ReportDialog';
import type { ReportTarget } from '../../reports/api/repository';
import type { SavedQuiz } from '../api/repository';
import type { RoundActions } from '../model/roundActions';
import { useQuizScreen } from '../hooks/useQuizScreen';
import type { QuestionEntry } from '../model/entries';
import { Cover } from './Cover';
import { Html } from './Html';
import { QuestionCard } from './QuestionCard';
import { QuizBar } from './QuizBar';
import { RoundDialog } from './RoundDialog';
import { roundDialogStrings } from './strings/RoundDialog.strings';
import { Results } from './Results';

function SaveWarning({
  wide,
  refused,
  onRetry,
}: {
  wide: boolean;
  refused: boolean;
  onRetry: () => void;
}) {
  return (
    <div className={wide ? 'wrap wide' : 'wrap'}>
      <div className="qz-warn" role="alert">
        <span>{refused ? s.saving.refused : s.saving.failed}</span>
        {refused ? null : (
          <button type="button" className={`${button.base} ${button.secondary}`} onClick={onRetry}>
            {s.saving.retry}
          </button>
        )}
      </div>
    </div>
  );
}

function ConfirmRound({ view }: { view: ReturnType<typeof useQuizScreen> }) {
  const { popups, session } = view;
  const { actions } = session;
  const kind = popups.confirming;
  if (!kind || !session.round) return null;
  const { answered, total } = score(session.round);
  return (
    <RoundDialog
      kind={kind}
      text={
        kind === 'finish'
          ? roundDialogStrings.finish.text(answered, total)
          : roundDialogStrings.restart.text
      }
      onConfirm={() => {
        popups.setConfirming(null);
        if (kind === 'finish') actions.finishNow();
        else actions.restart();
      }}
      onCancel={() => {
        popups.setConfirming(null);
        (kind === 'finish' ? view.finishRef : view.restartRef).current?.focus();
      }}
    />
  );
}

function QuizPopups({
  popups,
  target,
}: {
  popups: ReturnType<typeof useQuizScreen>['popups'];
  target: (e: QuestionEntry) => ReportTarget;
}) {
  return (
    <>
      <ImageViewer image={popups.zoom} onClose={() => popups.setZoom(null)} />
      <ReportDialog
        target={popups.reporting ? target(popups.reporting) : null}
        onClose={() => popups.setReporting(null)}
        onSent={() => {
          popups.setReporting(null);
          popups.setThanks(true);
        }}
      />
      {popups.thanks ? <StatusToast>{sharedStrings.reportThanks}</StatusToast> : null}
    </>
  );
}

function ResultsScreen({
  crumbs,
  course,
  actions,
  ...results
}: {
  crumbs: ReactNode;
  round: Round;
  entries: Map<string, QuestionEntry>;
  sectionName: string | null;
  stats: string;
  course: CourseRef;
  actions: RoundActions;
  onReport: (entry: QuestionEntry) => void;
}) {
  return (
    <>
      {crumbs}
      <Results
        {...results}
        onRepeatAll={actions.repeatAll}
        onRepeatWrong={actions.repeatWrong}
        onHome={actions.home}
      />
      <p className="wrap wide qz-foot">
        <Link to={paths.course(course)} className="underline">
          {s.results.course}
        </Link>
      </p>
    </>
  );
}

type QuizScreenProps = Parameters<typeof QuizScreen>[0];

function CoverScreen({
  view,
  ...props
}: QuizScreenProps & { view: ReturnType<typeof useQuizScreen> }) {
  const { quiz, section, course } = props;
  const { round, preferences, actions, records } = view.session;
  return (
    <>
      {props.crumbs}
      <Cover
        quiz={quiz}
        section={section}
        detail={props.detail}
        records={records}
        stats={paths.quizStats(course, quiz, quiz.sections.length > 1 ? section.id : null)}
        round={round}
        preferences={preferences}
        onChoose={actions.choose}
        onStart={actions.start}
        onResume={actions.resume}
        onDiscard={actions.discard}
        onTab={view.tab}
        focusTab={props.fromTab}
        heading={props.heading ?? null}
      />
      {quiz.footer ? <Html as="p" className="wrap wide qz-foot" html={quiz.footer} /> : null}
    </>
  );
}

export function QuizScreen(props: {
  quiz: QuizDetail;
  section: QuizSectionSummary;
  detail: QuizSectionDetail;
  course: CourseRef & { name: string; emoji: string };
  assessment: { id: string; name: string } | null;
  saved: SavedQuiz;
  fromTab: boolean;
  inRound: boolean;
  topics?: readonly string[] | null;
  heading?: string | null;
  crumbs: ReactNode;
}) {
  const { quiz, section, course, crumbs } = props;
  const view = useQuizScreen({ ...props, topics: props.topics ?? null });
  const { session, screen, popups } = view;
  const { round, current, entries, actions } = session;

  return (
    <>
      {screen === 'question' && round ? (
        <QuizBar
          round={round}
          backLabel={backLabel(course.name, props.assessment?.name)}
          fullscreen={view.fullscreen}
          onToggleFullscreen={view.toggleFullscreen}
          restartRef={view.restartRef}
          finishRef={view.finishRef}
          onBack={actions.home}
          onRestart={() => popups.setConfirming('restart')}
          onFinish={() => {
            view.askFinish(round);
          }}
        />
      ) : null}

      {session.saving === 'failed' || session.saving === 'refused' ? (
        <SaveWarning
          wide={screen !== 'question'}
          refused={session.saving === 'refused'}
          onRetry={actions.retrySaving}
        />
      ) : null}

      {screen === 'cover' ? <CoverScreen {...props} view={view} /> : null}

      {screen === 'question' && round && current ? (
        <>
          <QuestionCard
            // A new card for each question, so nothing of the one before (a pressed alternative) carries over.
            key={`${round.id}/${round.index}/${current.question.id}`}
            round={round}
            entry={current}
            sectionLabel={section.label}
            units={section.units}
            revealed={view.revealed}
            skippable={actions.skippable}
            paused={Boolean(popups.zoom ?? popups.confirming ?? popups.reporting)}
            onReveal={view.reveal}
            onAnswer={actions.answer}
            onSelfAssess={actions.selfAssess}
            onNext={actions.next}
            onSkip={actions.skip}
            onTimeout={actions.timeOut}
            onZoom={popups.setZoom}
            onReport={() => popups.setReporting(current)}
            essay={{
              onWrite: (text) => actions.draft({ text }),
              onToggle: actions.toggleCriterion,
              onConfirm: actions.answerEssay,
            }}
          />
        </>
      ) : null}

      {screen === 'results' && round ? (
        <ResultsScreen
          crumbs={crumbs}
          round={round}
          entries={entries}
          sectionName={quiz.sections.length > 1 ? section.name : null}
          stats={paths.quizStats(course, quiz, quiz.sections.length > 1 ? section.id : null)}
          course={course}
          actions={actions}
          onReport={popups.setReporting}
        />
      ) : null}

      <ConfirmRound view={view} />
      <QuizPopups popups={popups} target={view.target} />
    </>
  );
}
