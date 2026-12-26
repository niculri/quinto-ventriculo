// Tests which tests the CI leaves out: the listed ones, unless the tests are being repeated.
import { describe, expect, it } from 'vitest';
import { isQuarantined } from '../quarantine';

const LIST = [{ file: 'a/x.test.ts', test: 'group > waits' }];

describe('isQuarantined', () => {
  it('only the listed test of the listed file', () => {
    expect(isQuarantined('a/x.test.ts', 'group > waits', LIST, false)).toBe(true);
    expect(isQuarantined('a/x.test.ts', 'group > other', LIST, false)).toBe(false);
    expect(isQuarantined('b/x.test.ts', 'group > waits', LIST, false)).toBe(false);
  });

  it('a repetition runs it too: that is how its fix is seen', () => {
    expect(isQuarantined('a/x.test.ts', 'group > waits', LIST, true)).toBe(false);
  });
});
