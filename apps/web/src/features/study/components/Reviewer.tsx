// The study screen of a deck: the session's card and its answers, the menus, the keyboard and the end screens.
import { useEffect, useRef, useState } from 'react';
import { useApi } from '../../../shared/hooks/useApi';
import { studyScreen, studyScreenFull } from '../../../shared/ui/styles';
import { countFunnel } from '../../usage/api/count';
import { useDarkMode } from '../../../shared/hooks/useDarkMode';
import { deckTitle } from '../../catalog/model/tree';
import { descendants } from '../../catalog/model/tree';
import type { CourseDeckNode } from '../../catalog/model/tree';
import {
  answeredToday,
  canRedo,
  canUndo,
  cardKey,
  congrats,
  countsOf,
  flagOf,
  hasSeen,
  isShownCorrected,
} from '@qv/study';
import type { StudyData } from '@qv/study';
import { DaySummary } from './DaySummary';
import { LiveToast } from '../../../shared/ui/Toast';
import { useTitle } from '../../../shared/hooks/useTitle';
import {
  useCardTurn,
  useDoneSummary,
  useSessionLifecycle,
  useStudySession,
} from '../hooks/useStudySession';
import { useStudyShortcuts } from '../hooks/useStudyShortcuts';
import { useStudyFullscreen } from '../hooks/useStudyFullscreen';
import { useStudyExit } from '../hooks/useStudyExit';
import { useCardReport } from '../hooks/useCardReport';
import { useConnectionMessage } from '../hooks/useConnectionMessage';
import { useOpeningLoad } from '../hooks/useOpeningLoad';
import { toastText } from '../model/messages';
import { ReportEntry } from './ReportEntry';
import { SessionStatus } from './SessionStatus';
import { StudyCardArea } from './StudyCardArea';
import { StudyEnd } from './StudyEnd';
import { HeavyDayNotice, SessionStopped } from './StudyNotices';
import { StudyTopBar } from './StudyTopBar';
import { Welcome } from './Welcome';
import { useStudyActivity } from '../hooks/useStudyActivity';
import { sharedStrings } from '../../../shared/strings/shared.strings';
import { useAutoReveal } from '../hooks/useAutoReveal';
import { reviewerStrings } from './strings/Reviewer.strings';

interface ReviewerProps {
  node: CourseDeckNode;
  rootId: string;
  initial: StudyData;
}

function useStudyFunnel(done: boolean) {
  const api = useApi();
  const doneRef = useRef(false);
  useEffect(() => {
    countFunnel(api, 'study.open');
  }, [api]);
  useEffect(() => {
    if (done && !doneRef.current) {
      doneRef.current = true;
      countFunnel(api, 'study.done');
    }
  }, [api, done]);
}

function ReviewerOverlays({
  shown,
  revealed,
  turn,
  message,
  showWelcome,
  prefs,
  report,
}: {
  shown: boolean;
  revealed: boolean;
  turn: number;
  message: string | null;
  showWelcome: boolean;
  prefs: StudyData['prefs'];
  report: ReturnType<typeof useCardReport>;
}) {
  return (
    <>
      <SessionStatus shown={shown} revealed={revealed} turn={turn} />
      <LiveToast message={message} corner />
      {showWelcome && shown ? <Welcome prefs={prefs} /> : null}
      {report.reporting ? (
        <ReportEntry entry={report.reporting} onClose={report.close} onSent={report.onSent} />
      ) : null}
    </>
  );
}

function ReviewerNotices({
  load,
  shown,
  deckPath,
  failure,
  saves,
}: {
  load: ReturnType<typeof useOpeningLoad>;
  shown: boolean;
  deckPath: string;
  failure: ReturnType<typeof useStudySession>['state']['failure'];
  saves: ReturnType<typeof useStudySession>['saves'];
}) {
  return (
    <>
      {load.heavy && shown ? (
        <HeavyDayNotice
          opening={load.opening}
          minutes={load.minutes}
          deckPath={deckPath}
          onGoOn={load.goOn}
        />
      ) : null}
      {failure ? <SessionStopped failure={failure} saves={saves} /> : null}
    </>
  );
}

function ReviewerMain({
  state,
  act,
  saves,
  held,
  night,
  node,
  exit,
  initial,
  done,
  withSummary,
  autoRevealSeconds,
  autoRevealPaused,
}: {
  state: ReturnType<typeof useStudySession>['state'];
  act: ReturnType<typeof useStudySession>['act'];
  saves: ReturnType<typeof useStudySession>['saves'];
  held: boolean;
  night: boolean;
  node: CourseDeckNode;
  exit: ReturnType<typeof useStudyExit>;
  initial: StudyData;
  done: boolean;
  withSummary: boolean;
  autoRevealSeconds: number;
  autoRevealPaused: boolean;
}) {
  const { shown, revealed, failure } = state;
  const { fullAnki: full, fourButtons, showAnswerTimer } = initial.prefs;
  if (shown) {
    return (
      <StudyCardArea
        act={act}
        shown={shown}
        revealed={revealed}
        failed={!!failure || held}
        night={night}
        fourButtons={fourButtons}
        timer={showAnswerTimer}
        corrected={isShownCorrected(state)}
        autoRevealSeconds={autoRevealSeconds}
        autoRevealPaused={autoRevealPaused}
      />
    );
  }
  return (
    <StudyEnd
      info={done ? congrats(state) : null}
      hasSeen={(id) => hasSeen(state, id)}
      full={full}
      node={node}
      exit={exit}
      summary={
        withSummary ? (
          <DaySummary node={node} prefs={initial.prefs} saved={() => saves.saved()} />
        ) : null
      }
    />
  );
}

export function Reviewer({ node, rootId, initial }: ReviewerProps) {
  const night = useDarkMode();
  const { fullscreen, toggle: toggleFullscreen } = useStudyFullscreen();
  const autoReveal = useAutoReveal();
  const { state, act, saves, unsaved, held } = useStudySession(initial, rootId);

  const rootName = deckTitle(node);
  const [scopeDecks] = useState(() => new Set(descendants(node).map((n) => n.id)));
  const exit = useStudyExit(node);
  const { shown, revealed, failure } = state;
  const { fullAnki: full, fourButtons } = initial.prefs;
  const load = useOpeningLoad(countsOf(state), full, initial.plan.medianAnswerMs);
  const report = useCardReport();
  const toast = state.toast ? toastText(state.toast, full) : null;
  const connection = useConnectionMessage(unsaved, held);
  const message = connection ?? toast ?? (report.sent ? sharedStrings.reportThanks : null);

  useTitle(reviewerStrings.studyTitle(rootName));
  useSessionLifecycle(act, saves, state.data);
  useStudyShortcuts(act, revealed, full, fourButtons, toggleFullscreen);

  const done = useStudyActivity(rootId, state);
  useStudyFunnel(done);
  const withSummary = useDoneSummary(done, () => answeredToday(state, scopeDecks));
  const showWelcome = !full && !initial.prefs.welcomeSeen;
  const turn = useCardTurn(shown ? cardKey(shown.entry) : '');
  // «Reportar error» is disabled while no card is shown.
  /* v8 ignore next */
  const reportShown = () => report.open(shown?.entry ?? null);

  return (
    <div className={fullscreen ? studyScreenFull : studyScreen}>
      {/* A screen reader says where it is; the end of the session has its own title. */}
      {shown ? <h1 className="sr-only">{reviewerStrings.studyTitle(rootName)}</h1> : null}
      <StudyTopBar
        counts={countsOf(state)}
        shown={shown}
        flag={flagOf(state)}
        canUndo={canUndo(state) && !held}
        canRedo={canRedo(state) && !held}
        fullscreen={fullscreen}
        onToggleFullscreen={toggleFullscreen}
        act={act}
        node={node}
        exit={exit}
        full={full}
        fourButtons={fourButtons}
        medianAnswerMs={initial.plan.medianAnswerMs}
        onReport={reportShown}
        revealed={revealed}
        answered={state.answeredInSession}
        unsaved={unsaved}
        held={held}
        autoRevealSeconds={autoReveal.seconds}
        onAutoRevealChange={autoReveal.setSeconds}
      />

      <ReviewerNotices
        load={load}
        shown={!!shown}
        deckPath={exit.to}
        failure={failure}
        saves={saves}
      />
      <ReviewerMain
        state={state}
        act={act}
        saves={saves}
        held={held}
        night={night}
        node={node}
        exit={exit}
        initial={initial}
        done={done}
        withSummary={withSummary}
        autoRevealSeconds={autoReveal.seconds}
        autoRevealPaused={Boolean(report.reporting) || showWelcome}
      />

      <ReviewerOverlays
        shown={!!shown}
        revealed={revealed}
        turn={turn}
        message={message}
        showWelcome={showWelcome}
        prefs={initial.prefs}
        report={report}
      />
    </div>
  );
}
