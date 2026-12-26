// The clock of the tests: it starts at the same moment in every run and moves on as the real one does, so no test
// depends on the hour or the day it runs. A test about a change of day sets its own time with `vi.setSystemTime`.
import { once } from './shared';

/** A Monday at noon in Chile: hours away from 4:00, when the study day starts. */
export const START = Date.parse('2026-12-28T12:00:00-03:00');

const moved = once('moved', () => ({ ms: 0 }));

/** Moves the clock forward, also for the databases in memory: two records that need different times do not wait. */
export function moveClock(ms: number): void {
  moved.ms += ms;
}

export function startClock(): void {
  const Real = globalThis.Date;
  const began = Real.now();
  const now = () => START + Real.now() - began + moved.ms;
  globalThis.Date = new Proxy(Real, {
    construct: (target, args: unknown[], newTarget) =>
      Reflect.construct(
        target,
        args.length > 0 ? args : [now()],
        newTarget === globalThis.Date ? target : newTarget,
      ) as Date,
    get: (target, key) => (key === 'now' ? now : (Reflect.get(target, key) as unknown)),
  });
}
