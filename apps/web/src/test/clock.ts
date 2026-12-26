// The clock of the web's tests: it starts at the same moment in every run and moves on as the real one does, so no test
// depends on the hour or the day it runs. A test about a change of day sets its own time with `vi.setSystemTime`.

/** A Monday at noon in Chile: hours away from 4:00, when the study day starts. */
const START = Date.parse('2026-12-28T12:00:00-03:00');

export function startTestClock(start = START): void {
  const Real = Date;
  const began = Real.now();
  const now = () => start + Real.now() - began;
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
