// What an earlier page left waiting is somebody's: with nobody signed in nothing is read or sent (the rest, in the
// tests of StepSaver).
import { expect, it, vi } from 'vitest';
import type { QuizRepository } from '../repository';
import { sendKept } from '../sendKept';

it('with nobody signed in there is nothing to send', async () => {
  const load = vi.fn();
  const repository = { owner: () => null, load } as unknown as QuizRepository;
  expect(await sendKept(repository, 'q', new Set())).toBe(true);
  expect(load).not.toHaveBeenCalled();
});
