// The point of a chart under the pointer, the finger or the keyboard (← →), for its tip.
import { useState } from 'react';
import type { KeyboardEvent, PointerEvent } from 'react';

/**
 * Keeps where the pointer is as a fraction of the width, not as a point: the point comes from the points the chart has
 * now, so a hover while the chart is still empty finds its day when the days arrive.
 */
export function useChartPoint(n: number, bars: boolean) {
  const [pos, setPos] = useState<number | null>(null);
  const clamp = (i: number) => Math.min(n - 1, Math.max(0, i));
  const pointAt = (f: number) => clamp(bars ? Math.floor(f * n) : Math.round(f * (n - 1)));
  /** Where point i sits, in percent of the width. */
  const xOf = (i: number) => (bars ? (100 * (i + 0.5)) / n : n > 1 ? (100 * i) / (n - 1) : 50);
  const at = pos === null || n === 0 ? null : pointAt(pos);
  const pick = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    setPos(Math.min(1, Math.max(0, (e.clientX - r.left) / Math.max(1, r.width))));
  };
  const onKeyDown = (e: KeyboardEvent) => {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!step || n === 0) return;
    e.preventDefault();
    setPos(xOf(clamp((at ?? n - 1) + step)) / 100);
  };
  const clear = () => {
    setPos(null);
  };
  /** A finger also «leaves» when it lifts: the tip stays until another tap or the chart loses focus. */
  const leave = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse') clear();
  };
  return { at, pick, onKeyDown, clear, leave, xOf };
}
