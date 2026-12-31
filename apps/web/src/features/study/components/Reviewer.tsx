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

export function Reviewer({ node, rootId, initial }: ReviewerProps) {
  const night = useDarkMode();
  const { fullscreen, toggle: toggleFullscreen } = useStudyFullscreen();
  const { state, act, saves, unsaved, held } = useStudySession(initial, rootId);

  const rootName = deckTitle(node);
  const [scopeDecks] = useState(() => new Set(descendants(node).map((n) => n.id)));
  const exit = useStudyExit(node);
  const { shown, revealed, failure } = state;
  const { fullAnki: full, fourButtons, showAnswerTimer } = initial.prefs;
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
  const summary = withSummary ? (
    <DaySummary node={node} prefs={initial.prefs} saved={() => saves.saved()} />
  ) : null;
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
      />

      {load.heavy && shown ? (
        <HeavyDayNotice
          opening={load.opening}
          minutes={load.minutes}
          deckPath={exit.to}
          onGoOn={load.goOn}
        />
      ) : null}

      {failure ? <SessionStopped failure={failure} saves={saves} /> : null}

      {shown ? (
        <StudyCardArea
          act={act}
          shown={shown}
          revealed={revealed}
          failed={!!failure || held}
          night={night}
          fourButtons={fourButtons}
          timer={showAnswerTimer}
        />
      ) : (
        <StudyEnd
          info={done ? congrats(state) : null}
          hasSeen={(id) => hasSeen(state, id)}
          full={full}
          node={node}
          exit={exit}
          summary={summary}
        />
      )}

      <SessionStatus shown={!!shown} revealed={revealed} turn={turn} />
      <LiveToast message={message} corner />

      {!full && !initial.prefs.welcomeSeen && shown ? <Welcome prefs={initial.prefs} /> : null}

      {report.reporting ? (
        <ReportEntry entry={report.reporting} onClose={report.close} onSent={report.onSent} />
      ) : null}
    </div>
  );
}
