// Tests that what a test takes from the computer is seen, directly or through what it uses, and that reading modules is not.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { readdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import net from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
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

it('a package that looks for something as it is loaded is not the test’s doing', () => {
  const folder = mkdtempSync(join(tmpdir(), 'qv-memory-'));
  const file = join(folder, 'package.cjs');
  writeFileSync(file, "module.exports = require('node:fs').existsSync('/');");
  takeOutside();
  expect(createRequire(import.meta.url)(file)).toBe(true);
  expect(takeOutside()).toEqual([]);
  rmSync(folder, { recursive: true });
});

it('a module that is loaded is not a file the test reads', async () => {
  await import('node:readline');
  await import('../wait');
  expect(takeOutside()).toEqual([]);
});
