// The tests that failed by chance and wait for their fix: they do not run in the CI, only when the tests are repeated.
import list from '../../../quarantine.json' with { type: 'json' };

interface Quarantined {
  file: string;
  test: string;
}

/** `test` is the names of its groups and its own, joined with « > ». The list's limits are in packages/ops. */
export function isQuarantined(
  file: string,
  test: string,
  waiting: readonly Quarantined[] = list,
  repeating = !!process.env.QV_REPEAT,
): boolean {
  return !repeating && waiting.some((q) => q.file === file && q.test === test);
}
