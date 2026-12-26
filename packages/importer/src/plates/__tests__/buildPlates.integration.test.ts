// Building «Atlas anatomía»: images keyed by their bytes, a hash that follows the content, and the export's own
// fields left out.
import { rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { EXPORT_DIR, platesRoot } from '../../test/platesFixtures';
import { buildPlates } from '../buildPlates';
import { readPlates } from '../readPlates';

let root = '';
afterEach(() => rm(root, { recursive: true, force: true }));
const build = async () => buildPlates(await readPlates(join(root, 'content'), root));

describe('buildPlates', () => {
  it('each plate as the database takes it, with its images as plates/<hash>.webp', async () => {
    root = await platesRoot();
    const { bundle, media } = await build();
    const [one] = bundle.plates;
    expect(one).toMatchObject({
      id: 'netter:p-1',
      bookId: 'netter',
      printedPage: 1,
      pdfPage: 11,
      width: 1000,
    });
    expect(one!.terms).toEqual([{ text: 'Nervio uno', marks: [0], place: 'label', number: '1' }]);
    expect(one!.imageKey).toMatch(/^plates\/[0-9a-f]{32}\.webp$/);
    expect(one!.imageKey).not.toBe(one!.thumbKey);
    expect(media.size).toBe(6);
    expect((await media.get(one!.imageKey)!.read()).toString()).toBe('full netter:p-1');
    expect(bundle.books.map((b) => [b.id, b.position, b.shortTitle])).toEqual([
      ['netter', 0, 'netter'],
      ['rojas', 1, 'rojas'],
    ]);
    expect(bundle.vocabulary).toMatchObject({ id: 'atlas-anatomia', qualifiers: ['cortado'] });
    expect(bundle.vocabulary).not.toHaveProperty('$comment');
  });

  it('the same export gives the same hashes; another image gives another key and hash', async () => {
    root = await platesRoot();
    const first = await build();
    const again = await build();
    expect(again.bundle).toEqual(first.bundle);
    await writeFile(join(root, EXPORT_DIR, 'netter/p-1.webp'), 'otra imagen');
    const changed = await build();
    expect(changed.bundle.plates[0]!.hash).not.toBe(first.bundle.plates[0]!.hash);
    expect(changed.bundle.plates[1]!.hash).toBe(first.bundle.plates[1]!.hash);
  });

  it('a missing image stops it', async () => {
    root = await platesRoot();
    await rm(join(root, EXPORT_DIR, 'rojas/p-3.thumb.webp'));
    await expect(build()).rejects.toMatchObject({ kind: 'material' });
    await expect(build()).rejects.toThrow(/Falta la imagen/);
  });
});
