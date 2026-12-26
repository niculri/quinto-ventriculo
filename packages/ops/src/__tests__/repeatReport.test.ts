// Tests what is read from the reports of Vitest and Playwright: the failed tests, with their file and their groups.
import { describe, expect, it } from 'vitest';
import { playwrightFailures, vitestFailures } from '../repeatReport';

describe('vitestFailures', () => {
  it('names each failed test, and the file when it failed before its tests', () => {
    const report = JSON.stringify({
      testResults: [
        {
          name: '/repo/a/x.test.ts',
          status: 'failed',
          assertionResults: [
            { ancestorTitles: ['group'], title: 'waits', status: 'failed' },
            { ancestorTitles: ['group'], title: 'goes on', status: 'passed' },
          ],
        },
        { name: '/repo/a/y.test.ts', status: 'failed', assertionResults: [] },
        { name: '/repo/a/z.test.ts', status: 'passed', assertionResults: [] },
      ],
    });
    expect(vitestFailures(report, '/repo')).toEqual([
      { file: 'a/x.test.ts', test: 'group > waits' },
      { file: 'a/y.test.ts', test: '(el archivo entero)' },
    ]);
  });
});

describe('playwrightFailures', () => {
  it('names each failed test with its groups and the browser it failed in', () => {
    const file = 'cards.spec.ts';
    const spec = (title: string, ...tests: [string, string][]) => ({
      title,
      tests: tests.map(([projectName, status]) => ({ projectName, status })),
    });
    const report = JSON.stringify({
      suites: [
        {
          title: file,
          file,
          specs: [spec('opens', ['desktop', 'expected'], ['phone', 'unexpected'])],
          suites: [{ title: 'the list', file, specs: [spec('moves', ['desktop', 'unexpected'])] }],
        },
      ],
    });
    expect(playwrightFailures(report)).toEqual([
      { file: 'apps/web/e2e/cards.spec.ts', test: 'opens [phone]' },
      { file: 'apps/web/e2e/cards.spec.ts', test: 'the list > moves [desktop]' },
    ]);
  });
});
