// Tests for running SQL through psql: its arguments, what it gives back, and that no error shows the connection
// string or its password. psql itself is replaced.
import { EventEmitter } from 'node:events';
import { afterEach, describe, expect, it, vi } from 'vitest';

const URL = 'postgresql://owner.ref:s3cr%40t@db.example:5432/postgres';

interface Child extends EventEmitter {
  stdout: EventEmitter;
  stderr: EventEmitter;
  stdin: { end: (text: string) => void };
}

async function load(script: (child: Child) => void) {
  const seen: { args?: readonly string[]; env?: Record<string, string | undefined>; sql?: string } =
    {};
  vi.resetModules();
  vi.doMock('node:child_process', () => ({
    spawn: (_: string, args: readonly string[], options: { env: Record<string, string> }) => {
      const child: Child = Object.assign(new EventEmitter(), {
        stdout: new EventEmitter(),
        stderr: new EventEmitter(),
        stdin: { end: (sql: string) => (seen.sql = sql) },
      });
      Object.assign(seen, { args, env: options.env });
      queueMicrotask(() => script(child));
      return child;
    },
  }));
  const { runPsql } = await import('../psql');
  return { run: () => runPsql(URL, 'select 1;'), seen };
}

afterEach(() => vi.doUnmock('node:child_process'));

describe('runPsql', () => {
  it('sends the script, stops at the first error and gives back what it printed', async () => {
    const { run, seen } = await load((child) => {
      child.stdout.emit('data', Buffer.from('{"a":1}\n'));
      child.emit('close', 0);
    });
    expect(await run()).toBe('{"a":1}');
    expect(seen.args).toEqual(['-X', '-q', '-A', '-t', '-v', 'ON_ERROR_STOP=1', URL, '-f', '-']);
    expect(seen.sql).toBe('select 1;');
    expect(seen.env).toMatchObject({ PGCLIENTENCODING: 'UTF8' });
  });

  it('an error says what psql said, without the connection string or the password', async () => {
    const { run } = await load((child) => {
      child.stderr.emit('data', Buffer.from(`could not connect to ${URL}: s3cr@t s3cr%40t\n`));
      child.emit('close', 2);
    });
    const error = await run().catch((e: unknown) => e);
    expect(error).toBeInstanceOf(Error);
    expect(String(error)).toBe('Error: could not connect to <cadena de conexión>: *** ***');
  });

  it('a silent failure gives its code; a psql that does not start, its message', async () => {
    const silent = await load((child) => child.emit('close', 3));
    await expect(silent.run()).rejects.toThrow('psql terminó con el código 3');
    const missing = await load((child) =>
      child.emit('error', new Error(`spawn psql ENOENT ${URL}`)),
    );
    await expect(missing.run()).rejects.toThrow('spawn psql ENOENT <cadena de conexión>');
  });
});

describe('withoutSecrets', () => {
  it('a string without a password only loses the string itself', async () => {
    const { withoutSecrets } = await import('../psql');
    expect(withoutSecrets('x postgres://db.example/p y', 'postgres://db.example/p')).toBe(
      'x <cadena de conexión> y',
    );
  });

  it('a password with a stray % is hidden as written', async () => {
    const { withoutSecrets } = await import('../psql');
    expect(withoutSecrets('bad pa%zz word', 'postgres://u:pa%zz@db.example/p')).toBe(
      'bad *** word',
    );
  });
});
