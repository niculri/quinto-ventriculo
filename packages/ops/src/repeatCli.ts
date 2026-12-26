// `npm run repeat`: runs tests several times in a different order; in GitHub it also writes the summary of the run.
import { spawnSync } from 'node:child_process';
import { appendFileSync, existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { git } from './gitBase';
import { USAGE, parseRepeatArgs, repeatTests } from './repeat';
import { repositoryRoot } from './repositoryRoot';

const options = parseRepeatArgs(process.argv.slice(2));
if (!options) {
  console.error(USAGE);
  process.exit(2);
}

const root = repositoryRoot();
const changed = options.changedSince === null ? null : changedFiles(options.changedSince);
const folder = mkdtempSync(join(tmpdir(), 'qv-repeat-'));
const reportFile = join(folder, 'report.json');
const result = repeatTests(
  {
    root,
    reportFile,
    run: (args, cwd, env) =>
      spawnSync('npx', args, { cwd, env: { ...process.env, ...env }, stdio: 'inherit' }).status ??
      1,
    takeReport: () => {
      if (!existsSync(reportFile)) return null;
      const text = readFileSync(reportFile, 'utf8');
      rmSync(reportFile);
      return text;
    },
    now: () => Date.now(),
    log: (line) => console.log(line),
  },
  options,
  changed,
);
rmSync(folder, { recursive: true });

for (const line of result.lines) (result.ok ? console.log : console.error)(line);
if (process.env.GITHUB_STEP_SUMMARY) {
  appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${result.lines.join('\n\n')}\n\n`);
  if (!result.ok) console.log(`::error::${result.lines.join('%0A')}`);
}
if (!result.ok) process.exitCode = 1;

function changedFiles(base: string): string[] {
  const listed = git(root, ['diff', '--name-only', '--diff-filter=AMR', base, 'HEAD']);
  if (listed === null) {
    console.error(`No encuentro «${base}»: sin esa base no sé qué pruebas cambiaron.`);
    process.exit(1);
  }
  return listed.split('\n').filter(Boolean);
}
