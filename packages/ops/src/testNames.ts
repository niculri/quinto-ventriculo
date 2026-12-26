// The test names rule: a test lives in a __tests__ folder next to what it tests and is named after it.

const TEST = /\.test\.tsx?$/;
const SOURCE_EXTENSIONS = ['.ts', '.tsx', '.js', '.mjs'];

const isTestFile = (path: string) => TEST.test(path);

// `dir/__tests__/X.test.ts(x)` follows the rule when `dir/X` exists with one of the source extensions. An
// integration test (`X.integration.test.ts(x)`, and `X.contract.integration.test.ts(x)` for two sides that must agree)
// is named after what it covers, and also lives in a __tests__ folder.
export function followsRule(path: string, exists: (path: string) => boolean): boolean {
  const parts = path.split('/');
  const name = parts.pop()!;
  if (parts.pop() !== '__tests__') return false;
  if (/^[^.]+(\.contract)?\.integration\.test\.tsx?$/.test(name)) return true;
  const base = [...parts, name.replace(TEST, '')].join('/');
  return SOURCE_EXTENSIONS.some((ext) => exists(base + ext));
}

export function breakingRule(
  files: readonly string[],
  exists: (path: string) => boolean,
): string[] {
  return files.filter((f) => isTestFile(f) && !followsRule(f, exists)).sort();
}

export interface TestNamesResult {
  ok: boolean;
  lines: string[];
}

export function checkTestNames(breaking: readonly string[]): TestNamesResult {
  if (breaking.length === 0)
    return { ok: true, lines: ['Nombres de pruebas: todas siguen la regla.'] };
  return {
    ok: false,
    lines: [
      `Pruebas que no siguen la regla de nombres (${breaking.length}):`,
      ...breaking.map((f) => `  ${f}`),
      'Una unitaria se llama como el archivo que prueba y va en __tests__/ junto a él (X.ts → __tests__/X.test.ts); ' +
        'una de integración, __tests__/<nombre>.integration.test.ts(x); la que compara dos lados que tienen que ' +
        'calzar, __tests__/<nombre>.contract.integration.test.ts(x).',
    ],
  };
}
