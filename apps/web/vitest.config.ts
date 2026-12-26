// Vitest project of the web: its tests in jsdom.
import babel from '@rolldown/plugin-babel';
import react from '@vitejs/plugin-react';
import { defineProject } from 'vitest/config';
import { compilerPreset } from './build/reactCompiler.ts';
import { sameEveryRun } from '../../vitestGroups.ts';

// The compiler wraps each component in cache checks (`if ($[0] !== x)`) that v8 reports as branches of the source file
// and that no source line can reach; the coverage run measures the source as written, the normal run the compiled code.
// `npm run coverage` sets QV_COVERAGE=1; the flag on the command line counts too, for a run by hand.
const measuringCoverage =
  process.env.QV_COVERAGE === '1' ||
  process.argv.some((arg) => arg === '--coverage' || arg.startsWith('--coverage.'));

export default defineProject({
  plugins: [react(), ...(measuringCoverage ? [] : [babel({ presets: [compilerPreset] })])],
  test: {
    ...sameEveryRun,
    name: 'web',
    // Whether the compiler is on, so that a test notices if it stops being applied.
    env: { ...sameEveryRun.env, QV_COMPILED: measuringCoverage ? '0' : '1' },
    environment: 'jsdom',
    setupFiles: [...sameEveryRun.setupFiles, './src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}', 'build/**/*.test.ts'],
    // A whole study session in the browser's DOM takes seconds, more with the machine busy.
    testTimeout: 60_000,
  },
});
