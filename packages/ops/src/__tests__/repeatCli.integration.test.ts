// Tests for the repeat command: what it asks of git, the report it reads and the summary it leaves in GitHub.
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { runCli } from './runCli';

let folder: string;
let summary: string;
beforeAll(() => {
  folder = mkdtempSync(join(tmpdir(), 'qv-repeat-test-'));
  summary = join(folder, 'summary.md');
});
beforeEach(() => writeFileSync(summary, ''));
afterAll(() => rmSync(folder, { recursive: true, force: true }));

const REPORT = JSON.stringify({
  testResults: [{ name: '/repo/a.test.ts', status: 'failed', assertionResults: [] }],
});

/** `status` is what npx leaves; a failure writes a report. */
function run(
  line: string,
  status: number | null,
  env: Record<string, string> = {},
  diff: string | null = '',
) {
  const spawnSync = vi.fn((_: string, args: string[]) => {
    const file = args.find((a) => a.startsWith('--outputFile.json='))!.split('=')[1]!;
    if (status === 1) writeFileSync(file, REPORT);
    return { status };
  });
  const result = runCli(() => import('../repeatCli'), {
    argv: line.split(' '),
    env: { GITHUB_STEP_SUMMARY: '', ...env },
    mocks: {
      'node:child_process': () => ({ spawnSync }),
      '../gitBase': () => ({ git: () => diff }),
      '../repositoryRoot': () => ({ repositoryRoot: () => '/repo' }),
    },
  });
  return result.then((r) => ({ ...r, spawnSync }));
}

describe('npm run repeat', () => {
  it('without knowing what to repeat, it tells how it is used', async () => {
    const r = await run('nothing', 0);
    expect(r.code).toBe(2);
    expect(r.err[0]).toContain('Uso: npm run repeat');
  });

  it('runs every round and leaves 0', async () => {
    const r = await run('vitest --rounds 2', 0);
    expect(r).toMatchObject({ code: 0 });
    expect(r.out.at(-1)).toBe('2 vueltas, sin ninguna falla.');
    expect(r.spawnSync).toHaveBeenCalledTimes(2);
  });

  it('a failure leaves 1, and in GitHub also the summary and the error of the run', async () => {
    const r = await run('vitest --rounds 1', 1, { GITHUB_STEP_SUMMARY: summary });
    expect(r.code).toBe(1);
    expect(r.err.join('\n')).toContain('Falló 1 de 1 veces: a.test.ts > (el archivo entero)');
    expect(readFileSync(summary, 'utf8')).toContain('a.test.ts');
    expect(r.out.at(-1)).toMatch(/^::error::1 vueltas, con fallas:%0AFalló/);
  });

  it('a run that a signal ends is a failure, and a good summary has no error', async () => {
    expect((await run('vitest --rounds 1', null)).code).toBe(1);
    const good = await run('vitest --rounds 1', 0, { GITHUB_STEP_SUMMARY: summary });
    expect(good.out.join('\n')).not.toContain('::error::');
    expect(readFileSync(summary, 'utf8')).toContain('sin ninguna falla');
  });

  it('only what changed since a commit; a commit it cannot find is an error', async () => {
    const r = await run('vitest --rounds 1 --changed-since main', 0, {}, 'x.ts\nx.test.ts\n');
    expect(r.spawnSync.mock.calls[0]![1].at(-1)).toBe('x.test.ts');
    const lost = await run('vitest --changed-since main', 0, {}, null);
    expect(lost.code).toBe(1);
    expect(lost.err[0]).toContain('No encuentro «main»');
  });
});
