// The images of any answer, signed wherever they are named.
import { expect, it } from 'vitest';
import { MediaSigner } from '../mediaSigner';
import { signImages } from '../signImages';

it('signs the images of the texts and the figures, and leaves the rest', async () => {
  const signer = new MediaSigner('s'.repeat(32));
  const signed = await signImages(
    {
      html: '<img data-media="notes/a.webp">',
      figures: [{ kind: 'image', media: 'quizzes/b.webp' }],
      points: 2,
      none: null,
    },
    signer,
    0,
  );
  expect(signed.html).toContain('src="/api/media/notes/a.webp?');
  expect(signed.figures).toEqual([
    { kind: 'image', media: 'quizzes/b.webp', src: await signer.url('quizzes/b.webp', 0) },
  ]);
  expect(signed).toMatchObject({ points: 2, none: null });
});
