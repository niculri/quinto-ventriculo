// Tests for the release:check command: where it takes each setting from, the image store it asks, and the code it
// leaves. psql, the store and the list itself are replaced.
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import type { ReleaseCheckEnvironment } from '../releaseCheck';
import { runCli } from './runCli';

const ROOT = '/repo';
const R2 = {
  R2_ACCOUNT_ID: 'account',
  R2_ACCESS_KEY_ID: 'key',
  R2_SECRET_ACCESS_KEY: 'secret',
  R2_BUCKET: 'bucket',
};
const NO_SETTINGS = {
  CONTENT_DATABASE_URL: '',
  USERS_DATABASE_URL: '',
  R2_ACCOUNT_ID: '',
  R2_ACCESS_KEY_ID: '',
  R2_SECRET_ACCESS_KEY: '',
  R2_BUCKET: '',
};

async function load(
  argv: string[],
  {
    env = {},
    file = null,
    check = async () => 0,
    stored = () => true,
  }: {
    env?: Record<string, string>;
    file?: string | null;
    check?: (env: ReleaseCheckEnvironment) => Promise<number>;
    stored?: (key: string) => boolean;
  } = {},
) {
  const psql: { url: string; script: string }[] = [];
  const stores: Record<string, unknown>[] = [];
  const seen: { environment?: ReleaseCheckEnvironment } = {};
  const result = await runCli(() => import('../releaseCheckCli'), {
    argv,
    env: { ...NO_SETTINGS, ...env },
    mocks: {
      'node:fs/promises': () => ({
        readFile: async (path: string) => {
          if (path !== join(ROOT, '.env.cloud') || file === null) throw new Error('ENOENT');
          return file;
        },
      }),
      '../repositoryRoot': () => ({ repositoryRoot: () => ROOT }),
      '../psql': () => ({
        runPsql: async (url: string, script: string) => {
          psql.push({ url, script });
          return 'ok';
        },
      }),
      '@qv/importer': () => ({
        r2Media: (config: Record<string, unknown>) => {
          stores.push(config);
          return { has: async (key: string) => stored(key) };
        },
      }),
      '../releaseCheck': () => ({
        releaseCheck: (environment: ReleaseCheckEnvironment) => {
          seen.environment = environment;
          return check(environment);
        },
      }),
    },
  });
  return { ...result, psql, stores, environment: seen.environment! };
}

describe('npm run release:check', () => {
  it('--help prints the usage and reads nothing; an argument it does not know leaves 2', async () => {
    const help = await load(['--help']);
    expect(help.out.join('\n')).toContain('Uso: npm run release:check');
    expect(help.code).toBe(0);
    const unknown = await load(['--now']);
    expect(unknown.err[0]).toContain('No entiendo «--now»');
    expect(unknown.code).toBe(2);
  });

  it('leaves the code of the list, and each database gets its own address', async () => {
    const r = await load([], {
      env: { CONTENT_DATABASE_URL: 'postgres://content', USERS_DATABASE_URL: 'postgres://users' },
      check: async (env) => {
        await env.content('c');
        await env.users('u');
        env.log('una línea');
        return 1;
      },
    });
    expect(r.code).toBe(1);
    expect(r.psql).toEqual([
      { url: 'postgres://content', script: 'c' },
      { url: 'postgres://users', script: 'u' },
    ]);
    expect(r.out).toEqual(['una línea']);
    expect(r.environment.today).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('a setting missing in the shell is read from .env.cloud', async () => {
    const r = await load([], {
      file: 'export USERS_DATABASE_URL="postgres://from-file"\n',
      check: async (env) => {
        await env.users('u');
        return 0;
      },
    });
    expect(r.psql).toEqual([{ url: 'postgres://from-file', script: 'u' }]);
  });

  it('without the content database it says it could not read the draft and leaves 2', async () => {
    const r = await load([], {
      file: 'OTHER=1\n',
      check: async (env) => {
        await env.content('c');
        return 0;
      },
    });
    expect(r.code).toBe(2);
    expect(r.err).toEqual(['No pude leer el borrador: falta CONTENT_DATABASE_URL']);
    const thrown = await load([], { check: () => Promise.reject(new Error('psql: timeout')) });
    expect(thrown.err).toEqual(['No pude leer el borrador: psql: timeout']);
    const odd = await load([], { check: vi.fn().mockRejectedValue('odd') });
    expect(odd.err).toEqual(['No pude leer el borrador: odd']);
  });

  it('the images: invalid keys are missing without asking, the rest asked once each', async () => {
    const asked: string[] = [];
    let missing: string[] = [];
    const r = await load([], {
      env: R2,
      stored: (key) => {
        asked.push(key);
        return key !== 'cards/b.png';
      },
      check: async (env) => {
        missing = await env.missingImages(['cards/a.png', '../x', 'cards/b.png', 'cards/a.png']);
        return 0;
      },
    });
    expect(r.stores).toEqual([
      {
        contentUrl: '',
        contentServiceKey: '',
        r2AccountId: 'account',
        r2AccessKeyId: 'key',
        r2SecretAccessKey: 'secret',
        r2Bucket: 'bucket',
      },
    ]);
    expect(asked.sort()).toEqual(['cards/a.png', 'cards/b.png']);
    expect(missing).toEqual(['../x', 'cards/b.png']);
  });

  it('without the store settings it names them and asks nothing', async () => {
    let error: unknown;
    const r = await load([], {
      env: { R2_ACCOUNT_ID: 'account', R2_BUCKET: 'bucket' },
      check: async (env) => {
        error = await env.missingImages(['cards/a.png']).catch((e: unknown) => e);
        return 0;
      },
    });
    expect(String(error)).toBe('Error: faltan R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY');
    expect(r.stores).toEqual([]);
  });
});
