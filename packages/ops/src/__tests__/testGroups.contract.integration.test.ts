// The tests of the code never read the author's real content: what does is a `*.content.ts`, out of the CI of a push.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { git } from '../gitBase';
import { repositoryRoot } from '../repositoryRoot';

it('only a *.content.ts reads the private material of this computer', () => {
  const root = repositoryRoot();
  const tests = (git(root, ['ls-files', '--', '*.test.ts', '*.test.tsx']) ?? '')
    .split('\n')
    .filter(Boolean);
  const reading = tests.filter((f) =>
    readFileSync(join(root, f), 'utf8').includes('privateMaterial()'),
  );
  expect(tests.length).toBeGreaterThan(500);
  expect(reading.filter((f) => !f.endsWith('testGroups.contract.integration.test.ts'))).toEqual([]);
});
