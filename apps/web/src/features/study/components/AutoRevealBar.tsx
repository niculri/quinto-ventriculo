// Non-shifting countdown bar inside StudyCardArea that auto-reveals the answer when time expires (D9).
import { useEffect, useState } from 'react';
import { autoRevealBarStrings as s } from './strings/AutoRevealBar.strings';

const TICK_MS = 100;

export function AutoRevealBar({
  seconds,
  paused,
  onExpire,
}: {
  seconds: number;
  paused: boolean;
  onExpire: () => void;
}) {
  const totalMs = seconds * 1000;
  const [leftMs, setLeftMs] = useState(totalMs);
  const expired = leftMs <= 0;

  useEffect(() => {
    if (paused || expired) return;
    let last = Date.now();
    const id = setInterval(() => {
      const now = Date.now();
      const delta = Math.max(0, now - last);
      last = now;
      setLeftMs((prev) => Math.max(0, prev - delta));
    }, TICK_MS);
    return () => clearInterval(id);
  }, [paused, expired]);

  useEffect(() => {
    if (!paused && expired) onExpire();
  }, [paused, expired, onExpire]);

  const secsLeft = Math.ceil(leftMs / 1000);
  const pct = (leftMs / totalMs) * 100;
  const urgent = secsLeft <= 3;

  return (
    <>
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-surface-2"
        aria-hidden="true"
      >
        <div
          className={`h-full transition-[width] duration-100 linear ${urgent ? 'bg-state-learn' : 'bg-brand'}`}
          style={{ width: `${pct}%` }}
        />
      </div>
      <span
        role="timer"
        aria-label={s.remainingLabel(secsLeft)}
        className={`pointer-events-none absolute top-2 right-2 rounded-md border border-border bg-surface/90 px-1.5 py-0.5 text-xs font-medium tabular-nums ${
          urgent ? 'text-state-learn' : 'text-muted'
        }`}
      >
        {s.seconds(secsLeft)}
      </span>
    </>
  );
}
