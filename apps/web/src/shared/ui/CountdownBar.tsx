// The time left for a question or a station, as a bar that empties (pausing while `paused`); at zero, `onTimeout`.
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { countdownBarStrings as s } from './strings/CountdownBar.strings';

const TICK_MS = 250;

export function CountdownBar({
  seconds,
  paused = false,
  onTimeout,
}: {
  seconds: number;
  paused?: boolean;
  onTimeout: () => void;
}) {
  const [left, setLeft] = useState(seconds * 1000);
  const leftRef = useRef(seconds * 1000);
  const timeout = useEffectEvent(onTimeout);
  useEffect(() => {
    if (paused || leftRef.current <= 0) return;
    const end = Date.now() + leftRef.current;
    const id = setInterval(() => {
      const ms = Math.max(0, end - Date.now());
      leftRef.current = ms;
      setLeft(ms);
      if (!ms) {
        clearInterval(id);
        timeout();
      }
    }, TICK_MS);
    return () => {
      clearInterval(id);
      leftRef.current = Math.max(0, end - Date.now());
    };
  }, [paused, seconds]);
  const secondsLeft = Math.ceil(left / 1000);
  return (
    <div
      role="progressbar"
      aria-label={s.left}
      aria-valuemin={0}
      aria-valuemax={seconds}
      aria-valuenow={secondsLeft}
      aria-valuetext={s.seconds(secondsLeft)}
      className="h-1.5 overflow-hidden rounded-full bg-surface-2"
    >
      <div
        className={`h-full rounded-full ${left < 10_000 ? 'bg-state-learn' : 'bg-brand'}`}
        style={{ width: `${(100 * left) / (seconds * 1000)}%` }}
      />
    </div>
  );
}
