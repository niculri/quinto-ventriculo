// Text checks on the workflows and the hook: only a CI run of a push to main deploys, and they agree on what runs.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CI_IGNORED_PATHS, CI_WORKFLOW_FILE, ciIgnored } from '../deployCi';
import { repositoryRoot } from '../repositoryRoot';

const workflow = (name: string) =>
  readFileSync(join(repositoryRoot(), '.github', 'workflows', name), 'utf8');

describe('GitHub workflows', () => {
  const ci = workflow('ci.yml');
  const deploy = workflow('deploy.yml');
  const watch = workflow('watch.yml');

  it('the CI runs for what changes; every night the watch repeats every test, in parts that together are all', () => {
    expect(ci).not.toMatch(/^\s*schedule:/m);
    expect(ci).toMatch(/^\s{2}workflow_dispatch:/m);
    expect(watch).toMatch(/schedule:\s+- cron: '\d+ \d+ \* \* \*'/);
    expect(watch).toContain('shard: [1, 2, 3, 4, 5]\n');
    expect(watch).toContain('--shard=${{ matrix.shard }}/5');
    expect(watch).toContain('part: [1/6, 2/6, 3/6, 4/6, 5/6, 6/6]');
    expect(watch).toMatch(/part: 1\/2 \}[\s\S]*part: 2\/2 \}/);
    for (const project of ['desktop', 'phone', 'iphone']) {
      expect(watch).toContain(`--project=${project}`);
    }
  });

  it('only what is downloaded is asked for again, never a test', () => {
    for (const w of [ci, watch]) {
      expect(w).not.toContain('npm ci');
      expect(w).not.toContain('playwright install');
      expect(w).not.toMatch(/continue-on-error|--retry|--retries=[1-9]/);
    }
  });

  it('a push or a pull request of only docs does not run the CI: the same list as npm run deploy', () => {
    const lists = [...ci.matchAll(/paths-ignore: \[(.*)\]/g)].map((m) =>
      m[1]!.split(',').map((p) => p.trim().replace(/^'|'$/g, '')),
    );
    expect(lists).toEqual([[...CI_IGNORED_PATHS], [...CI_IGNORED_PATHS]]);
    for (const path of ['docs/configuracion.md', '.claude/specs/x.md', 'README.md', 'CLAUDE.md']) {
      expect(ciIgnored(path)).toBe(true);
    }
    for (const path of [
      'packages/anki-search/README.md',
      'apps/web/src/app.tsx',
      'package.json',
      'content/catalog.json',
      'docs.ts',
      '.github/workflows/ci.yml',
    ]) {
      expect(ciIgnored(path)).toBe(false);
    }
  });

  it('a run by hand does not cancel a push run of the same commit (nor the other way round)', () => {
    expect(ci).toContain('group: ci-${{ github.event_name }}-${{ github.ref }}');
  });

  it('npm run deploy and deploy.yml look at the same workflow', () => {
    expect(CI_WORKFLOW_FILE).toBe('ci.yml');
    expect(ci).toMatch(/^name: CI$/m);
    expect(deploy).toMatch(/workflows: \[CI\]/);
  });

  it('deploy.yml deploys only a CI run triggered by a push to this repository', () => {
    expect(deploy).toContain("github.event.workflow_run.event == 'push'");
    expect(deploy).toContain("github.event.workflow_run.conclusion == 'success'");
    expect(deploy).toContain(
      'github.event.workflow_run.head_repository.full_name == github.repository',
    );
    expect(deploy).not.toMatch(/^\s*schedule:/m);
  });

  it('knip, the test names and the quarantine are checked in npm run check and in the CI', () => {
    const { scripts } = JSON.parse(
      readFileSync(join(repositoryRoot(), 'package.json'), 'utf8'),
    ) as { scripts: Record<string, string> };
    for (const script of ['knip', 'test-names', 'quarantine']) {
      expect(scripts.check).toContain(`npm run ${script}`);
      expect(ci).toContain(`npm run ${script}`);
    }
  });

  it('a ship/ branch enters main only after every other job', () => {
    const jobs = [...ci.slice(ci.indexOf('\njobs:')).matchAll(/^ {2}([\w-]+):$/gm)].map(
      (m) => m[1]!,
    );
    const needs = /needs: \[(.+)\]/.exec(ci.slice(ci.indexOf('\n  to-main:')))![1]!.split(', ');
    expect([...needs, 'to-main'].sort()).toEqual([...jobs].sort());
    expect(ci).toContain("startsWith(github.ref, 'refs/heads/ship/')");
  });

  it('the ratchets of a ship/ branch compare with main, not with its own previous push', () => {
    const step = ci.slice(ci.indexOf('- name: Ratchets'), ci.indexOf('- run: npm run test-names'));
    expect(step).toMatch(
      /GITHUB_REF#refs\/heads\/ship\/[\s\S]*BASE_SHA=refs\/heads\/main[\s\S]*git fetch/,
    );
  });

  it('the parts of Vitest are as many as the ones asked for', () => {
    // The unit tests apart: between the two jobs, every test of the code.
    for (const [job, shards] of [
      ['unit', '1, 2'],
      ['integration', '1, 2, 3, 4'],
    ] as const) {
      const part = ci.slice(ci.indexOf(`\n  ${job}:`), ci.indexOf(`npm run test:${job} -- `) + 200);
      expect(part).toContain(`shard: [${shards}]\n`);
      expect(part).toContain(`--reporter=blob --shard=\${{ matrix.shard }}/${shards.slice(-1)}`);
    }
  });

  it("Chromium's end to end tests run in parallel parts that together run every spec", () => {
    const shards = /shard: \[([\d, ]+)\]/
      .exec(ci.slice(ci.indexOf('\n  e2e:')))?.[1]
      ?.split(',')
      .map((n) => Number(n.trim()));
    expect(shards).toEqual([1, 2, 3, 4, 5, 6]);
    expect(ci).toContain('--project=desktop --project=phone --shard=${{ matrix.shard }}/6');
    expect(ci).toContain('name: playwright-report-${{ matrix.shard }}');
  });

  it('every project of the end to end config is run by the CI, and none waits for another', () => {
    const config = readFileSync(
      join(repositoryRoot(), 'apps', 'web', 'playwright.config.ts'),
      'utf8',
    );
    const projects = [...config.matchAll(/\bname: '(\w+)'/g)].map((m) => m[1]!).sort();
    const named = [...new Set([...ci.matchAll(/--project=(\w+)/g)].map((m) => m[1]!))].sort();
    expect(projects).toEqual(['desktop', 'iphone', 'phone']);
    expect(named).toEqual(projects);
    // A project that depends on others would run all of them again in every part.
    expect(config).not.toContain('dependencies:');
  });

  it('the pre-push hook does not run in the CI', () => {
    const hook = readFileSync(join(repositoryRoot(), '.githooks', 'pre-push'), 'utf8');
    expect(hook).toContain('CI');
    expect(hook).toContain('--no-verify');
  });
});
