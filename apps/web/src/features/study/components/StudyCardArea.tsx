// The card being studied (with its timer, when the student wants it) and its answers under it.
import type { Shown } from '@qv/study';
import type { StudyActions } from '../hooks/useStudySession';
import { AnswerTimer } from './AnswerTimer';
import { AutoRevealBar } from './AutoRevealBar';
import { StudyAnswers } from './StudyAnswers';
import { StudyCard } from './StudyCard';
import { reviewScreenStrings } from './strings/ReviewScreen.strings';

export function StudyCardArea({
  act,
  shown,
  revealed,
  failed,
  night,
  fourButtons,
  timer,
  autoRevealSeconds,
  autoRevealPaused,
}: {
  act: StudyActions;
  shown: Shown;
  revealed: boolean;
  failed: boolean;
  night: boolean;
  fourButtons: boolean;
  /** «Mostrar el temporizador». */
  timer: boolean;
  /** Optional auto-reveal countdown in seconds (0 = off). */
  autoRevealSeconds: number;
  /** Pauses the auto-reveal countdown while a modal/dialog is open. */
  autoRevealPaused: boolean;
}) {
  return (
    <>
      <div className="relative min-h-0 flex-1 overflow-hidden rounded-xl border border-border">
        <StudyCard
          entry={shown.entry}
          revealed={revealed}
          night={night}
          onMissing={() => act.skipMissing(shown.entry)}
        />
        {/* Over the card's bottom corner, so neither the card nor the buttons move for it: at the top, a card's first
            line, as wide as a phone, would run under it. */}
        {autoRevealSeconds > 0 && !revealed ? (
          <AutoRevealBar
            key={`${shown.shownAt}:${autoRevealSeconds}`}
            seconds={autoRevealSeconds}
            paused={autoRevealPaused || failed}
            onExpire={act.reveal}
          />
        ) : null}
        {timer ? (
          <AnswerTimer shownAt={shown.shownAt} capSecs={shown.capSecs} revealed={revealed} />
        ) : null}
      </div>
      <div className="py-2" aria-label={reviewScreenStrings.answer} role="group">
        <StudyAnswers
          act={act}
          shown={shown}
          revealed={revealed}
          fourButtons={fourButtons}
          failed={failed}
        />
      </div>
    </>
  );
}
