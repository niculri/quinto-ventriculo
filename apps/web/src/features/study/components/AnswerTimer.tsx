// «Mostrar el temporizador», as in Anki: the seconds on the card, counted up from when it was shown to the preset's
// maximum answer time (in red once there), that stop when the answer is shown and stay there.
import { useEffect, useState } from 'react';
import { answerTimerStrings as s } from './strings/AnswerTimer.strings';

const TICK_MS = 250;

export function AnswerTimer({
  shownAt,
  capSecs,
  revealed,
}: {
  shownAt: number;
  capSecs: number;
  revealed: boolean;
}) {
  const [now, setNow] = useState(shownAt);
  // Until the first tick of a new card, the time of the one before is not counted from it.
  const seconds = Math.min(capSecs, Math.max(0, Math.floor((now - shownAt) / 1000)));
  const capped = seconds >= capSecs;
  useEffect(() => {
    if (revealed || capped) return;
    const id = setInterval(() => setNow(Date.now()), TICK_MS);
    return () => clearInterval(id);
  }, [shownAt, revealed, capped]);
  return (
    <span
      role="timer"
      aria-label={s.label}
      className={`pointer-events-none absolute right-2 bottom-2 rounded-md border border-border bg-surface px-1.5 py-0.5 text-xs font-medium tabular-nums ${capped ? 'text-state-learn' : 'text-muted'}`}
    >
      {s.clock(Math.floor(seconds / 60), seconds % 60)}
    </span>
  );
}
