// `npm run quarantine`: fails when quarantine.json has too many tests, or one that has been there too long.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { QUARANTINE_FILE, checkQuarantine } from './quarantine';
import { repositoryRoot } from './repositoryRoot';

const root = repositoryRoot();
const result = checkQuarantine(readFileSync(join(root, QUARANTINE_FILE), 'utf8'), Date.now(), (f) =>
  existsSync(join(root, f)),
);
for (const line of result.lines) (result.ok ? console.log : console.error)(line);
if (!result.ok) process.exitCode = 1;
