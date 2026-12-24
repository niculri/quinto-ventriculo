// The two groups of tests: the code (every push) and the author's real content (`*.real.test.ts`, once a day, in the
// private repository's workflow). `QV_TESTS=content` picks the second.
import { configDefaults } from 'vitest/config';

const REAL = '**/*.real.test.ts';

export const testGroup =
  process.env.QV_TESTS === 'content'
    ? { include: [REAL] }
    : { exclude: [...configDefaults.exclude, REAL] };
