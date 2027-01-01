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
  corrected,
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
  /** The card was substantively corrected since the student last reviewed it. */
  corrected: boolean;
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
        {corrected ? (
          <span
            data-testid="card-corrected"
            title={reviewScreenStrings.correctedTitle}
            className="pointer-events-none absolute bottom-2 left-2.5 z-10 rounded-full border border-amber-300 bg-amber-50/95 px-2.5 py-0.5 text-xs font-medium text-amber-900 dark:border-amber-800 dark:bg-amber-950/90 dark:text-amber-200"
          >
            {reviewScreenStrings.corrected}
          </span>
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
