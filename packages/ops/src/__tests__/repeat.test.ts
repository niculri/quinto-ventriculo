// Tests the repetition: what each round runs, when it stops for time and how it tells what failed.
import { describe, expect, it } from 'vitest';
import { parseRepeatArgs, repeatTests, testsOf } from '../repeat';
import type { RepeatOptions } from '../repeat';

const MINUTE = 60_000;
const options = (over: Partial<RepeatOptions> = {}): RepeatOptions => ({
  layer: 'vitest',
  rounds: 3,
  seed: 700,
  budgetMinutes: Infinity,
  changedSince: null,
  rest: [],
  ...over,
});
const failed = (title: string) =>
  JSON.stringify({
    testResults: [
      {
        name: '/repo/a.test.ts',
        status: 'failed',
        assertionResults: [{ ancestorTitles: [], title, status: 'failed' }],
      },
    ],
  });

/** Each round takes `minutes` and leaves what `rounds` says: null passes, a text fails with that report. */
function fake(rounds: (string | null)[], minutes = 1) {
  const calls: { args: readonly string[]; cwd: string; env: Record<string, string> }[] = [];
  let time = 0;
  return {
    calls,
    env: {
      root: '/repo',
      reportFile: '/tmp/r.json',
      run: (args: readonly string[], cwd: string, env: Record<string, string>) => {
        calls.push({ args, cwd, env });
        time += minutes * MINUTE;
        return rounds[calls.length - 1] == null ? 0 : 1;
      },
      takeReport: () => rounds[calls.length - 1] ?? null,
      now: () => time,
      log: () => undefined,
    },
  };
}

describe('parseRepeatArgs', () => {
  it('ten rounds from seed 1 unless it is told otherwise', () => {
    expect(parseRepeatArgs(['e2e'])).toEqual(options({ layer: 'e2e', rounds: 10, seed: 1 }));
    expect(
      parseRepeatArgs(
        'vitest --rounds 3 --seed 700 --budget 4 --changed-since main -- --shard=1/5'.split(' '),
      ),
    ).toEqual(options({ budgetMinutes: 4, changedSince: 'main', rest: ['--shard=1/5'] }));
  });

  it.each([[''], ['unit'], ['vitest --rounds'], ['vitest --rounds 0'], ['vitest --times 3']])(
    '«%s» is not understood',
    (line) => {
      expect(parseRepeatArgs(line.split(' '))).toBeNull();
    },
  );
});

describe('testsOf', () => {
  it("each layer takes its own, and the real content's are of the private repository", () => {
    const files = [
      'a/__tests__/x.test.tsx',
      'a/x.tsx',
      'db/tests/__tests__/plates.real.test.ts',
      'apps/web/e2e/cards.spec.ts',
      'apps/web/e2e/helpers.ts',
    ];
    expect(testsOf('vitest', files)).toEqual(['a/__tests__/x.test.tsx']);
    expect(testsOf('e2e', files)).toEqual(['apps/web/e2e/cards.spec.ts']);
  });
});

describe('repeatTests', () => {
  it('each round has its seed, and runs what is in quarantine', () => {
    const f = fake([]);
    expect(repeatTests(f.env, options({ rest: ['--shard=1/5'] }), null)).toEqual({
      ok: true,
      lines: ['3 vueltas, sin ninguna falla.'],
    });
    expect(f.calls.map((c) => c.args[3])).toEqual(
      [700, 701, 702].map((s) => `--sequence.seed=${s}`),
    );
    expect(f.calls[0]).toMatchObject({ cwd: '/repo', env: { QV_REPEAT: '1' } });
    expect(f.calls[0]!.args).toContain('--shard=1/5');
  });

  it("Playwright's run in the web's folder, without second chances", () => {
    const f = fake([]);
    repeatTests(f.env, options({ layer: 'e2e', rounds: 1 }), ['apps/web/e2e/cards.spec.ts']);
    expect(f.calls[0]).toMatchObject({
      cwd: '/repo/apps/web',
      env: { PLAYWRIGHT_JSON_OUTPUT_FILE: '/tmp/r.json' },
    });
    expect(f.calls[0]!.args).toEqual(expect.arrayContaining(['--retries=0', 'e2e/cards.spec.ts']));
  });

  it('goes on after a failure and says how many times each test failed, the most frequent first', () => {
    const f = fake([failed('once'), failed('twice'), failed('twice')]);
    const { ok, lines } = repeatTests(f.env, options(), null);
    expect(ok).toBe(false);
    expect(lines).toEqual([
      '3 vueltas, con fallas:',
      'Falló 2 de 3 veces: a.test.ts > twice',
      '  Para repetirla: npx vitest run a.test.ts --sequence.shuffle --sequence.seed=701',
      'Falló 1 de 3 veces: a.test.ts > once',
      '  Para repetirla: npx vitest run a.test.ts --sequence.shuffle --sequence.seed=700',
    ]);
  });

  it("a failure of Playwright's says how to repeat it", () => {
    const report = JSON.stringify({
      suites: [
        {
          title: 'cards.spec.ts',
          file: 'cards.spec.ts',
          specs: [{ title: 'opens', tests: [{ projectName: 'phone', status: 'unexpected' }] }],
        },
      ],
    });
    const { lines } = repeatTests(fake([report]).env, options({ layer: 'e2e', rounds: 1 }), null);
    expect(lines[1]).toBe('Falló 1 de 1 veces: apps/web/e2e/cards.spec.ts > opens [phone]');
    expect(lines[2]).toContain('playwright test e2e/cards.spec.ts --retries=0');
  });

  it('a round that ends badly without naming a test is a failure too', () => {
    const { ok, lines } = repeatTests(fake(['']).env, options({ rounds: 1 }), null);
    expect(ok).toBe(false);
    expect(lines[1]).toBe('Terminó mal sin decir qué prueba, con las semillas 700.');
  });

  it('does not start a round that would not fit in the time, and says so', () => {
    const f = fake([], 2);
    expect(repeatTests(f.env, options({ budgetMinutes: 5 }), null).lines).toEqual([
      '2 de 3 vueltas (no cupieron más), sin ninguna falla.',
    ]);
    // The first one always runs.
    expect(repeatTests(fake([], 9).env, options({ budgetMinutes: 5 }), null).lines[0]).toContain(
      '1 de 3',
    );
  });

  it('of what changed it runs only the tests; none, or too many, and it runs nothing', () => {
    const f = fake([]);
    repeatTests(f.env, options({ rounds: 1 }), ['a/x.ts', 'a/x.test.ts']);
    expect(f.calls[0]!.args.at(-1)).toBe('a/x.test.ts');
    const none = fake([]);
    expect(repeatTests(none.env, options(), ['a/x.ts']).lines[0]).toContain('No hay pruebas');
    const many = Array.from({ length: 61 }, (_, i) => `a/${i}.test.ts`);
    expect(repeatTests(none.env, options(), many)).toMatchObject({ ok: true });
    expect(none.calls).toEqual([]);
  });
});
