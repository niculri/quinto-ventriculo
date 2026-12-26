// The network of the tests: only this machine answers. Any other address fails at once and is noted, because the code
// under test may well swallow the error.
import net from 'node:net';
import { once } from './shared';

const LOCAL = new Set(['localhost', '127.0.0.1', '::1', '[::1]', '0.0.0.0', '']);

const attempts = once('attempts', (): string[] => []);

/** Where `connect` was asked to go (`connect(options)`, `connect(port, host)`, `connect(path)`), or null if local. */
function outside(args: readonly unknown[]): string | null {
  const first = Array.isArray(args[0]) ? (args[0] as unknown[])[0] : args[0];
  if (typeof first === 'object' && first !== null) {
    const { host, port, path } = first as { host?: string; port?: number; path?: string };
    // A TLS connection carries the path of the request beside its host; a socket of the machine has only the path.
    if (host === undefined || LOCAL.has(host)) return null;
    return `${host}:${port ?? path ?? ''}`;
  }
  const host = typeof args[1] === 'string' ? args[1] : '';
  return LOCAL.has(host) ? null : `${host}:${String(first)}`;
}

type Connect = (this: net.Socket, ...args: unknown[]) => net.Socket;

export function closeNetwork(): void {
  const socket = net.Socket.prototype as unknown as { connect: Connect };
  const { connect } = socket;
  socket.connect = function guarded(this: net.Socket, ...args: unknown[]) {
    const address = outside(args);
    if (address === null) return connect.apply(this, args);
    attempts.push(address);
    // Later, as a real refusal comes: the caller has had time to listen to the socket.
    setImmediate(() => this.destroy(new Error(`A test may not use the network: ${address}`)));
    return this;
  };
}

/** The addresses asked for since the last call. */
export const takeAttempts = (): string[] => attempts.splice(0);
