// Runs before every test file of the repository: the same hour, the same randomness and no network in each run.
import { resolve } from 'node:path';
import { afterAll, afterEach, beforeEach, expect } from 'vitest';
import { startClock } from './clock';
import { closeNetwork, takeAttempts } from './network';
import { fixRandom, seedRandom } from './random';
import { once } from './shared';
import { stopTimers, watchTimers } from './timers';

const root = `${resolve(import.meta.dirname, '../../..')}/`;
const file = (expect.getState().testPath ?? '').replace(root, '');

once('started', () => {
  startClock();
  fixRandom();
  closeNetwork();
  watchTimers();
  return true;
});
seedRandom(file);

// Each test has its own series, so it sees the same one alone or with the rest of its file.
beforeEach(() => {
  seedRandom(`${file} ${expect.getState().currentTestName ?? ''}`);
});

afterEach(() => {
  expect(takeAttempts(), 'addresses outside this computer that the test asked for').toEqual([]);
});

afterAll(() => {
  expect(stopTimers(), 'intervals nobody stopped by the end of the file').toEqual([]);
});
