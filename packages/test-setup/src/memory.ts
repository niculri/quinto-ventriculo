// What a test asks of the computer beyond memory: files, processes and connections. Only an integration test may, and
// a unit test that does it through a helper or a package is caught here, where the lint cannot see it.
import childProcess from 'node:child_process';
import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import net from 'node:net';
import { once } from './shared';

const asked = once('outside', () => new Set<string>());

// Node loading a module, TypeScript as it loads and Vitest doing its own work also read files: whose call it is, the nearest frame that is not
// Node's says it. Vitest is behind every frame of a test, further away.
function byTheTest(stack: string): boolean {
  // One function of Node's calls another, so this file's frames can come more than once.
  const frames = stack
    .split('\n')
    .slice(1)
    .filter((frame) => !frame.includes(import.meta.filename));
  const caller = frames.findIndex((frame) => !/\(?node:/.test(frame));
  if (frames.slice(0, caller).some((frame) => frame.includes('node:internal/modules')))
    return false;
  return caller >= 0 && !/node_modules\/(?:vitest|@vitest|vite|typescript)\//.test(frames[caller]!);
}

function note(what: string): void {
  const { stackTraceLimit } = Error;
  Error.stackTraceLimit = 30;
  const { stack = '' } = new Error();
  Error.stackTraceLimit = stackTraceLimit;
  if (byTheTest(stack)) asked.add(what);
}

type Callable = (this: unknown, ...args: unknown[]) => unknown;

function watch(owner: object, name: string, what: string): void {
  const functions = owner as Record<string, Callable>;
  const original = functions[name]!;
  const watched: Callable = function (...args) {
    note(what);
    return original.apply(this, args);
  };
  // `util.promisify` and the like read what hangs from the function.
  functions[name] = Object.setPrototypeOf(watched, original) as Callable;
}

const isFunction = (owner: object, name: string) =>
  typeof (owner as Record<string, unknown>)[name] === 'function' && /^[a-z]/.test(name);

export function watchOutside(): void {
  for (const name of Object.keys(fs)) if (isFunction(fs, name)) watch(fs, name, 'files');
  for (const name of Object.keys(fs.promises)) {
    if (isFunction(fs.promises, name)) watch(fs.promises, name, 'files');
  }
  for (const name of Object.keys(childProcess)) {
    if (isFunction(childProcess, name)) watch(childProcess, name, 'processes');
  }
  watch(net.Socket.prototype, 'connect', 'connections');
  watch(net.Server.prototype, 'listen', 'connections');
  syncBuiltinESMExports();
}

/** What was asked for since the last call. */
export function takeOutside(): string[] {
  const all = [...asked].sort();
  asked.clear();
  return all;
}
