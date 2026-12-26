// Runs the same tests several times, each round in another order whose seed is written down, and tells which failed.
import { playwrightFailures, vitestFailures } from './repeatReport';
import type { Failure } from './repeatReport';

export type Layer = 'vitest' | 'e2e';

export interface RepeatOptions {
  layer: Layer;
  rounds: number;
  /** The first round's seed; each round adds one. */
  seed: number;
  /** No round starts that would pass these minutes: a branch must not wait for every repetition. */
  budgetMinutes: number;
  /** Only the tests added or changed since this commit. */
  changedSince: string | null;
  /** What goes to Vitest or Playwright as it is. */
  rest: string[];
}

export interface RepeatEnvironment {
  root: string;
  run: (args: readonly string[], cwd: string, env: Record<string, string>) => number;
  /** Where each round leaves its JSON. */
  reportFile: string;
  /** Reads that file and deletes it, so a round that leaves none is not judged by the one before. */
  takeReport: () => string | null;
  now: () => number;
  log: (line: string) => void;
}

interface Round {
  seed: number;
  failures: Failure[];
  /** Ended in error without naming a test. */
  silent: boolean;
}

export interface RepeatResult {
  ok: boolean;
  lines: string[];
}

export const USAGE =
  'Uso: npm run repeat -- vitest|e2e [--rounds 10] [--seed 1] [--budget <minutos>] [--changed-since <commit>] [-- <opciones>]';
/** More changed files than these are the whole suite, and the nightly watch already repeats it. */
const MAX_CHANGED: Record<Layer, number> = { vitest: 60, e2e: 8 };
const MINUTE = 60_000;
const NUMBERS: Record<string, 'rounds' | 'seed' | 'budgetMinutes' | undefined> = {
  '--rounds': 'rounds',
  '--seed': 'seed',
  '--budget': 'budgetMinutes',
};

export function parseRepeatArgs(argv: readonly string[]): RepeatOptions | null {
  const [layer, ...others] = argv;
  if (layer !== 'vitest' && layer !== 'e2e') return null;
  const end = others.indexOf('--');
  const own = end < 0 ? others : others.slice(0, end);
  const options: RepeatOptions = {
    layer,
    rounds: 10,
    seed: 1,
    budgetMinutes: Infinity,
    changedSince: null,
    rest: end < 0 ? [] : others.slice(end + 1),
  };
  for (let i = 0; i < own.length; i += 2) {
    const value = own[i + 1];
    if (!value) return null;
    if (own[i] === '--changed-since') {
      options.changedSince = value;
      continue;
    }
    const name = NUMBERS[own[i]!];
    const number = Number(value);
    if (!name || !Number.isInteger(number) || number < 1) return null;
    options[name] = number;
  }
  return options;
}

export function testsOf(layer: Layer, files: readonly string[]): string[] {
  return layer === 'e2e'
    ? files.filter((f) => /^apps\/web\/e2e\/[^/]+\.spec\.ts$/.test(f))
    : files.filter((f) => /\.test\.tsx?$/.test(f) && !f.endsWith('.real.test.ts'));
}

export function repeatTests(
  env: RepeatEnvironment,
  options: RepeatOptions,
  changed: readonly string[] | null,
): RepeatResult {
  const files = changed && testsOf(options.layer, changed);
  if (files?.length === 0) return { ok: true, lines: ['No hay pruebas nuevas ni cambiadas.'] };
  if (files && files.length > MAX_CHANGED[options.layer]) {
    return {
      ok: true,
      lines: [
        `Cambiaron ${files.length} archivos de pruebas: son demasiados para repetirlos acá. Los repite la vigilancia de la noche.`,
      ],
    };
  }
  const rounds: Round[] = [];
  const start = env.now();
  let longest = 0;
  while (rounds.length < options.rounds) {
    const began = env.now();
    if (rounds.length > 0 && began - start + longest > options.budgetMinutes * MINUTE) break;
    const seed = options.seed + rounds.length;
    env.log(`\n— Vuelta ${rounds.length + 1} de ${options.rounds}, semilla ${seed}`);
    rounds.push(oneRound(env, options, files ?? [], seed));
    longest = Math.max(longest, env.now() - began);
  }
  return tell(options, rounds);
}

function oneRound(
  env: RepeatEnvironment,
  { layer, rest }: RepeatOptions,
  files: readonly string[],
  seed: number,
): Round {
  // The tests in quarantine run here: that is how it is seen whether they are fixed.
  const always = { QV_REPEAT: '1' };
  const code =
    layer === 'vitest'
      ? env.run(
          [
            ...['vitest', 'run', '--sequence.shuffle', `--sequence.seed=${seed}`],
            ...['--reporter=default', '--reporter=json', `--outputFile.json=${env.reportFile}`],
            ...rest,
            ...files,
          ],
          env.root,
          always,
        )
      : env.run(
          [
            ...['playwright', 'test', '--retries=0', '--reporter=line,json'],
            ...rest,
            ...files.map((f) => f.replace('apps/web/', '')),
          ],
          `${env.root}/apps/web`,
          { ...always, PLAYWRIGHT_JSON_OUTPUT_FILE: env.reportFile },
        );
  const report = env.takeReport();
  if (code === 0) return { seed, failures: [], silent: false };
  const failures = report
    ? layer === 'vitest'
      ? vitestFailures(report, env.root)
      : playwrightFailures(report)
    : [];
  return { seed, failures, silent: failures.length === 0 };
}

function tell({ layer, rounds: asked }: RepeatOptions, rounds: readonly Round[]): RepeatResult {
  const done =
    rounds.length < asked
      ? `${rounds.length} de ${asked} vueltas (no cupieron más)`
      : `${asked} vueltas`;
  const seedsOf = new Map<string, { failure: Failure; seeds: number[] }>();
  for (const { seed, failures } of rounds) {
    for (const failure of failures) {
      const name = `${failure.file} > ${failure.test}`;
      const known = seedsOf.get(name) ?? { failure, seeds: [] };
      known.seeds.push(seed);
      seedsOf.set(name, known);
    }
  }
  const silent = rounds.filter((r) => r.silent).map((r) => r.seed);
  if (seedsOf.size === 0 && silent.length === 0) {
    return { ok: true, lines: [`${done}, sin ninguna falla.`] };
  }
  const lines = [...seedsOf]
    .sort(([, a], [, b]) => b.seeds.length - a.seeds.length)
    .flatMap(([name, { failure, seeds }]) => [
      `Falló ${seeds.length} de ${rounds.length} veces: ${name}`,
      `  Para repetirla: ${again(layer, failure, seeds[0]!)}`,
    ]);
  if (silent.length > 0) {
    lines.push(`Terminó mal sin decir qué prueba, con las semillas ${silent.join(', ')}.`);
  }
  return { ok: false, lines: [`${done}, con fallas:`, ...lines] };
}

function again(layer: Layer, { file }: Failure, seed: number): string {
  return layer === 'vitest'
    ? `npx vitest run ${file} --sequence.shuffle --sequence.seed=${seed}`
    : `cd apps/web && CI=1 npx playwright test ${file.replace('apps/web/', '')} --retries=0 --repeat-each=10`;
}
