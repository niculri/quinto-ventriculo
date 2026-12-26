// What failed in one round of tests, read from the JSON that Vitest or Playwright leaves.

export interface Failure {
  file: string;
  test: string;
}

interface VitestReport {
  testResults: {
    name: string;
    status: string;
    assertionResults: { ancestorTitles: string[]; title: string; status: string }[];
  }[];
}

interface Suite {
  title: string;
  file: string;
  suites?: Suite[];
  specs: { title: string; tests: { projectName: string; status: string }[] }[];
}

interface PlaywrightReport {
  suites: Suite[];
}

const WHOLE_FILE = '(el archivo entero)';

export function vitestFailures(report: string, root: string): Failure[] {
  const { testResults } = JSON.parse(report) as VitestReport;
  return testResults.flatMap(({ name, status, assertionResults }) => {
    const file = name.replace(`${root}/`, '');
    const failed = assertionResults
      .filter((t) => t.status === 'failed')
      .map((t) => ({ file, test: [...t.ancestorTitles, t.title].join(' > ') }));
    // A file whose preparation fails says so without naming a test.
    return failed.length === 0 && status === 'failed' ? [{ file, test: WHOLE_FILE }] : failed;
  });
}

export function playwrightFailures(report: string): Failure[] {
  const { suites } = JSON.parse(report) as PlaywrightReport;
  // The outer suite is the file itself.
  return suites.flatMap((s) => inSuite(s, []));
}

function inSuite(suite: Suite, groups: readonly string[]): Failure[] {
  return [
    ...suite.specs.flatMap(({ title, tests }) =>
      tests
        .filter((t) => t.status === 'unexpected')
        .map((t) => ({
          file: `apps/web/e2e/${suite.file}`,
          test: `${[...groups, title].join(' > ')} [${t.projectName}]`,
        })),
    ),
    ...(suite.suites ?? []).flatMap((s) => inSuite(s, [...groups, s.title])),
  ];
}
