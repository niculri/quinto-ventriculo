// Tests that what a test takes from the computer is seen, directly or through what it uses, and that reading modules is not.
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { readdir } from 'node:fs/promises';
import net from 'node:net';
import { beforeEach, expect, it } from 'vitest';
import { takeOutside } from '../memory';

beforeEach(() => {
  takeOutside();
});

it('sees files, by any of its ways, and forgets them once told', async () => {
  existsSync('/');
  expect(takeOutside()).toEqual(['files']);
  await readdir(import.meta.dirname);
  expect(takeOutside()).toEqual(['files']);
  expect(takeOutside()).toEqual([]);
});

it('sees processes and connections', async () => {
  execFileSync('true');
  const server = net.createServer();
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  await new Promise((resolve) => server.close(resolve));
  expect(takeOutside()).toEqual(['connections', 'processes']);
});

it('a module that is loaded is not a file the test reads', async () => {
  await import('node:readline');
  await import('../wait');
  expect(takeOutside()).toEqual([]);
});
