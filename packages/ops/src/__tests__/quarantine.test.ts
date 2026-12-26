// Tests the limits of the quarantine: how many tests, for how many days and what each one has to say.
import { describe, expect, it } from 'vitest';
import { checkQuarantine } from '../quarantine';

const NOW = Date.parse('2027-01-10T15:00:00Z');
const entry = (over: Record<string, unknown> = {}) => ({
  file: 'a/x.test.ts',
  test: 'group > waits',
  since: '2027-01-08',
  pending: 'QV-B012',
  ...over,
});
const check = (list: unknown) =>
  checkQuarantine(JSON.stringify(list), NOW, (f) => f === 'a/x.test.ts');

describe('checkQuarantine', () => {
  it('up to three tests pass, and it says how many', () => {
    expect(check([])).toEqual({ ok: true, lines: ['Cuarentena: 0 de 3 pruebas.'] });
    expect(check([entry(), entry(), entry()]).ok).toBe(true);
    expect(check([entry(), entry(), entry(), entry()]).lines).toEqual([
      'Hay 4 pruebas en cuarentena y el máximo es 3.',
    ]);
  });

  it('seven days are allowed and the eighth fails', () => {
    expect(check([entry({ since: '2027-01-03' })]).ok).toBe(true);
    const late = check([entry({ since: '2027-01-02' })]);
    expect(late.ok).toBe(false);
    expect(late.lines[0]).toContain('QV-B012 · a/x.test.ts > group > waits: lleva 8 días');
  });

  it('a date that has not come, or a file that is gone, does not hide a test', () => {
    expect(check([entry({ since: '2027-02-01' })]).lines[0]).toContain('no ha llegado');
    expect(check([entry({ file: 'b.test.ts' })]).lines[0]).toContain('no existe');
  });

  it.each([
    [{ a: 1 }],
    [[null]],
    [[entry({ file: 1 })]],
    [[entry({ test: null })]],
    [[entry({ since: 5 })]],
    [[entry({ since: 'ayer' })]],
    [[entry({ since: '2027-13-40' })]],
    [[entry({ pending: undefined })]],
    [[entry({ pending: 'después' })]],
  ])('%j is not a list it understands', (list) => {
    expect(check(list).ok).toBe(false);
  });

  it('nor is a file that is not JSON', () => {
    expect(checkQuarantine('[', NOW, () => true).ok).toBe(false);
  });
});
