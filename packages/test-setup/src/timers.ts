// The timers this repository's code leaves waiting at the end of a test file, which would run in the middle of the next
// one or when nothing is left.
import { promisify } from 'node:util';
import { once } from './shared';

type Handle = ReturnType<typeof setTimeout>;
type Start = (callback: (...args: unknown[]) => void, ms?: number, ...args: unknown[]) => Handle;

const waiting = once('timers', () => new Map<Handle, { trace: Error; repeats: boolean }>());

/** The line of this repository that asked for a timer, or null if a library or Node did. */
function askedBy(trace: Error): string | null {
  // The message, and the frame of the watched function itself.
  const caller = trace.stack?.split('\n')[2]?.trim() ?? '';
  return /node_modules|node:|wasm:/.test(caller) ? null : caller;
}

export function watchTimers(): void {
  const { setTimeout: later, setInterval: every, clearTimeout: stop } = globalThis;
  const watched = (start: Start, repeats: boolean): Start =>
    function timer(callback, ms, ...args) {
      const handle = start(() => {
        if (!repeats) waiting.delete(handle);
        callback(...args);
      }, ms);
      waiting.set(handle, { trace: new Error(), repeats });
      return handle;
    };
  const stopped = (handle?: Handle) => {
    if (handle !== undefined) waiting.delete(handle);
    stop(handle);
  };
  Object.assign(globalThis, {
    // `node:util` finds the promise version of setTimeout in this property.
    setTimeout: Object.assign(watched(later as Start, false), {
      [promisify.custom]: promisify(later),
    }),
    setInterval: watched(every as unknown as Start, true),
    clearTimeout: stopped,
    clearInterval: stopped,
  });
}

/**
 * Cancels the timers of this repository that still wait, and says which line asked for each that repeats: nothing would
 * ever stop it. Whether a single one still waits depends on how fast the file ran, so it is not an error.
 */
export function stopTimers(): string[] {
  const left: string[] = [];
  for (const [handle, { trace, repeats }] of waiting) {
    const line = askedBy(trace);
    if (line === null) continue;
    if (repeats) left.push(line);
    clearTimeout(handle);
  }
  waiting.clear();
  return left;
}
