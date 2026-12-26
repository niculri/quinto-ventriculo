// The adapter of «Publicaciones»: a refusal the panel can explain is an answer, and any other failure is not hidden.
import { expect, it } from 'vitest';
import { NO_PUBLISHING } from '../../../ports/publishing';
import type { Database } from '../call';
import { postgresPublishing } from '../publishing';

const failing = (error: Error) =>
  postgresPublishing({ call: () => Promise.reject(error) } as unknown as Database);
const request = { items: [{ id: 'note:A', from: null, to: 1 }] };
const raised = (message: string, code: string) => Object.assign(new Error(message), { code });

it('tells the refusals by their reason and piece', async () => {
  const refused = failing(raised('goes_with: deck:1', 'P0409')).publish(request, 'a');
  expect(await refused).toEqual({ refused: 'goes_with', item: 'deck:1' });
  const bare = failing(raised('not_ready', 'P0409')).publish(request, 'a');
  expect(await bare).toEqual({ refused: 'not_ready', item: '' });
});

it.each([raised('goes_with: x', '23505'), raised('something: else', 'P0409')])(
  'lets any other failure go on',
  async (error) => {
    await expect(failing(error).publish(request, 'a')).rejects.toBe(error);
    const said = { key: 'n', answer: 'same' as const };
    await expect(failing(error).answer('deck:1', 2, said)).rejects.toBe(error);
  },
);

it('is missing where it was not configured', async () => {
  await expect(NO_PUBLISHING.last()).rejects.toThrow('not configured');
});
