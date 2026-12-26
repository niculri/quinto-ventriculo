// Tests for the quarantine command: it reads the list of the repository and leaves the code of the check.
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runCli } from './runCli';

let root: string;
beforeAll(() => {
  root = mkdtempSync(join(tmpdir(), 'qv-quarantine-'));
});
afterAll(() => rmSync(root, { recursive: true, force: true }));

const run = (list: unknown) => {
  writeFileSync(join(root, 'quarantine.json'), JSON.stringify(list));
  return runCli(() => import('../quarantineCli'), {
    mocks: { '../repositoryRoot': () => ({ repositoryRoot: () => root }) },
  });
};

describe('npm run quarantine', () => {
  it('passes with an empty list', async () => {
    expect(await run([])).toMatchObject({ out: ['Cuarentena: 0 de 3 pruebas.'], code: 0 });
  });

  it('fails with a test whose file is not there', async () => {
    const r = await run([
      { file: 'gone.test.ts', test: 'x', since: '2026-12-27', pending: 'QV-B001' },
    ]);
    expect(r.code).toBe(1);
    expect(r.err[0]).toContain('ese archivo no existe');
  });
});
