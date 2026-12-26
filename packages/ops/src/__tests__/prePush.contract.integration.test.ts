// Tests for the pre-push hook's guards, with real pushes to a bare repository and a fake npx that logs its calls.
import { spawnSync } from 'node:child_process';
import {
  chmodSync,
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { repositoryRoot } from '../repositoryRoot';

const HOOK_FILES = ['pre-push', 'forbidden.mjs', 'coverage.sh'];

let root: string;
let code: string;
let npmLog: string;
let env: NodeJS.ProcessEnv;

const run = (cmd: string, args: string[], cwd = code) =>
  spawnSync(cmd, args, { cwd, env, encoding: 'utf8' });
const git = (...args: string[]) => {
  const r = run('git', args);
  if (r.status !== 0) throw new Error(`git ${args.join(' ')}: ${r.stderr}`);
  return r.stdout;
};
const commit = (file: string, text: string, message = 'cambio') => {
  writeFileSync(join(code, file), text);
  git('add', '-A');
  git('commit', '-q', '-m', message);
};
const push = () => run('git', ['push', 'origin', 'main']);
const remoteHead = () =>
  run('git', ['rev-parse', '--verify', '--quiet', 'main'], join(root, 'remote.git')).stdout.trim();
const npmCalls = () => {
  try {
    return readFileSync(npmLog, 'utf8').split('\n').filter(Boolean);
  } catch {
    return [];
  }
};
const privateList = (patterns: string) => {
  mkdirSync(join(root, 'quinto-ventriculo-privado', 'tests'), {
    recursive: true,
  });
  writeFileSync(join(root, 'quinto-ventriculo-privado', 'tests', 'prohibidos.txt'), patterns);
};

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'qv-pre-push-'));
  code = join(root, 'code');
  npmLog = join(root, 'npm.log');
  mkdirSync(join(code, '.githooks'), { recursive: true });
  mkdirSync(join(root, 'bin'));
  for (const f of HOOK_FILES) {
    copyFileSync(join(repositoryRoot(), '.githooks', f), join(code, '.githooks', f));
  }
  chmodSync(join(code, '.githooks', 'pre-push'), 0o755);
  writeFileSync(
    join(root, 'bin', 'npx'),
    `#!/bin/sh\necho "npx $* QV_REQUIRE_PRIVATE=\${QV_REQUIRE_PRIVATE:-}" >> "${npmLog}"\necho "git-env GIT_DIR=\${GIT_DIR:-} GIT_INDEX_FILE=\${GIT_INDEX_FILE:-}" >> "${npmLog}"\n[ ! -e "${root}/uncovered" ]\n`,
  );
  chmodSync(join(root, 'bin', 'npx'), 0o755);
  // Without CI, where the hook does nothing, and without this computer's private repository.
  const skip = new Set(['CI', 'GITHUB_ACTIONS', 'QV_PRIVATE_DIR', 'QV_REQUIRE_PRIVATE', 'GIT_DIR']);
  env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !skip.has(name)));
  env.PATH = `${join(root, 'bin')}:${process.env.PATH ?? ''}`;
  run('git', ['init', '-q', '--bare', join(root, 'remote.git')], root);
  git('init', '-q', '-b', 'main');
  git('config', 'user.name', 'Persona de Prueba');
  git('config', 'user.email', 'persona@example.com');
  git('config', 'core.hooksPath', '.githooks');
  git('config', 'commit.gpgsign', 'false');
  // The hook's own files are not part of what the tests push (they could carry an example email).
  mkdirSync(join(code, '.git', 'info'), { recursive: true });
  writeFileSync(join(code, '.git', 'info', 'exclude'), '.githooks/\n');
  git('remote', 'add', 'origin', join(root, 'remote.git'));
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

describe('the pre-push hook', () => {
  it('a push without code measures nothing: the rest runs in the CI', () => {
    commit('a.ts', 'export const a = 1;\n');
    const r = push();
    expect(r.status, r.stderr).toBe(0);
    expect(remoteHead()).toBe(git('rev-parse', 'HEAD').trim());
    expect(npmCalls()).toEqual([]);
  });

  it('where the private repository is, every push is compared with the creator’s picture', () => {
    privateList('');
    commit('a.ts', 'export const a = 1;\n');
    const r = push();
    expect(r.status, r.stderr).toBe(0);
    expect(npmCalls()).toContain('npx vitest run --project web creatorPhoto QV_REQUIRE_PRIVATE=1');
  });

  it('with qv.requirePrivate, a push that cannot be checked is refused', () => {
    git('config', 'qv.requirePrivate', 'true');
    commit('a.ts', 'export const a = 1;\n');
    const r = push();
    expect(r.status).not.toBe(0);
    expect(remoteHead()).toBe('');
    expect(r.stderr).toMatch(/no puedo revisar si el push trae datos prohibidos/);
    privateList('');
    expect(push().status).toBe(0);
  });

  it('from a linked worktree the check runs without its git variables, so its own git never writes in it', () => {
    privateList('');
    commit('a.ts', 'export const a = 1;\n');
    expect(push().status).toBe(0);
    const tree = join(root, 'tree');
    git('worktree', 'add', '-q', '-b', 'side', tree);
    mkdirSync(join(tree, '.githooks'));
    for (const f of HOOK_FILES) {
      copyFileSync(join(code, '.githooks', f), join(tree, '.githooks', f));
    }
    chmodSync(join(tree, '.githooks', 'pre-push'), 0o755);
    writeFileSync(join(tree, 'b.png'), 'no es una imagen');
    run('git', ['add', '-A'], tree);
    run('git', ['commit', '-q', '-m', 'side'], tree);
    const r = run('git', ['push', 'origin', 'side'], tree);
    expect(r.status, r.stderr).toBe(0);
    expect(npmCalls()).toContain('git-env GIT_DIR= GIT_INDEX_FILE=');
  });

  it('a forbidden email stops the push before anything is sent, and is not printed whole', () => {
    privateList('# comentario\n\nfulano\\.real\nsecreta s\\.a\\.\n');
    commit('a.ts', 'export const a = 1;\n');
    expect(push().status).toBe(0);
    const before = remoteHead();
    const calls = npmCalls().length;
    commit('b.ts', "export const owner = 'fulano.real@ug.uchile.cl';\n");
    const r = push();
    expect(r.status).not.toBe(0);
    expect(remoteHead()).toBe(before);
    expect(npmCalls()).toHaveLength(calls);
    expect(r.stderr).toMatch(/trae datos que no pueden ir a este repositorio/);
    expect(r.stderr).toMatch(/b\.ts:1 · patrón de la línea 3: .*f•••@ug\.uchile\.cl/);
    expect(r.stderr).not.toContain('fulano.real@');
  });

  it('reads every commit of the push, its message and its author, not only the final tree', () => {
    privateList('secreta s\\.a\\.\nfulano\\.real\n');
    commit('base.ts', 'export const base = 0;\n');
    expect(push().status).toBe(0);
    commit('a.ts', '// Secreta S.A.\n');
    commit('a.ts', '// limpio\n');
    let r = push();
    expect(r.status).not.toBe(0);
    expect(r.stderr).toMatch(/a\.ts:1 · patrón de la línea 1: \/\/ Secreta S\.A\./);
    git('reset', '-q', '--hard', 'HEAD~2');
    git('commit', '-q', '--allow-empty', '-m', 'Pedido de fulano.real@ug.uchile.cl');
    r = push();
    expect(r.status).not.toBe(0);
    expect(r.stderr).toMatch(/mensaje · patrón de la línea 2: Pedido de f•••@ug\.uchile\.cl/);
    git('reset', '-q', '--hard', 'HEAD~1');
    git(
      '-c',
      'user.email=fulano.real@example.com',
      'commit',
      '-q',
      '--allow-empty',
      '-m',
      'otro cambio',
    );
    r = push();
    expect(r.status).not.toBe(0);
    expect(r.stderr).toMatch(/autor o committer · patrón de la línea 2: f•••@example\.com/);
  });

  it('only what the remote does not have is read, and without the list the hook goes on', () => {
    commit('a.ts', '// Secreta S.A.\n');
    expect(push().status).toBe(0);
    privateList('secreta s\\.a\\.\n');
    commit('b.ts', 'export const b = 2;\n');
    const r = push();
    expect(r.status, r.stderr).toBe(0);
    expect(remoteHead()).toBe(git('rev-parse', 'HEAD').trim());
  });

  const COVERAGE =
    'npx vitest run --coverage --reporter=dot --silent=passed-only QV_REQUIRE_PRIVATE=';
  const code1 = () => {
    mkdirSync(join(code, 'packages'), { recursive: true });
    commit('packages/a.ts', 'export const a = 1;\n');
  };

  it('a push of code to any branch is stopped while its tests leave something uncovered', () => {
    writeFileSync(join(root, 'uncovered'), '');
    code1();
    const r = run('git', ['push', 'origin', 'HEAD:refs/heads/ship/x']);
    expect(r.status).not.toBe(0);
    expect(r.stderr).toMatch(/hay código sin cubrir/);
    expect(run('git', ['branch'], join(root, 'remote.git')).stdout).toBe('');
    expect(npmCalls()).toContain(COVERAGE);
    rmSync(join(root, 'uncovered'));
    expect(push().status).toBe(0);
  });

  it('what already passed, or is in main already, is not measured again', () => {
    code1();
    expect(push().status).toBe(0);
    const once = npmCalls();
    expect(once).toContain(COVERAGE);
    expect(run('git', ['push', 'origin', 'HEAD:refs/heads/ship/x']).status).toBe(0);
    commit('README.md', 'texto\n');
    expect(push().status).toBe(0);
    expect(run('git', ['push', 'origin', ':refs/heads/ship/x']).status).toBe(0);
    expect(npmCalls()).toEqual(once);
  });

  it('a folder that is not what is pushed cannot answer for it', () => {
    code1();
    writeFileSync(join(code, 'packages', 'b.ts'), 'export const b = 2;\n');
    const r = push();
    expect(r.status).not.toBe(0);
    expect(r.stderr).toMatch(/no es igual a lo que vas a subir/);
    expect(npmCalls()).toEqual([]);
  });
});
