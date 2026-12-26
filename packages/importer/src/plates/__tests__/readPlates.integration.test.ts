// Reading «Atlas anatomía»: the manifest, the vocabulary and each book, refused with the file and what is wrong.
import { rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { EXPORT_DIR, bookOf, plateOf, platesRoot } from '../../test/platesFixtures';
import { readPlates } from '../readPlates';

let root = '';
afterEach(() => rm(root, { recursive: true, force: true }));

describe('readPlates', () => {
  it('reads the manifest, the vocabulary and every book it names, in its order', async () => {
    root = await platesRoot();
    const r = await readPlates(join(root, 'content'), root);
    expect(r.manifest.books).toEqual(['netter', 'rojas']);
    expect(r.vocabulary.synonyms).toEqual([['proceso', 'apofisis']]);
    expect(r.files.map((f) => f.plates.length)).toEqual([2, 1]);
    expect(r.folder).toBe(join(root, EXPORT_DIR));
  });

  it('says which file is missing, is not JSON or is not valid, and what is wrong', async () => {
    root = await platesRoot();
    const content = join(root, 'content');
    await writeFile(join(root, EXPORT_DIR, 'rojas.json'), '{');
    await expect(readPlates(content, root)).rejects.toMatchObject({ kind: 'material' });
    await expect(readPlates(content, root)).rejects.toThrow(/rojas\.json no es JSON/);
    await writeFile(
      join(root, EXPORT_DIR, 'rojas.json'),
      JSON.stringify({
        book: bookOf('rojas'),
        plates: [plateOf('rojas', 3, 'x'), plateOf('rojas', 3, 'x')],
      }),
    );
    await expect(readPlates(content, root)).rejects.toThrow(
      /rojas\.json no es válido: plates\.1: rojas:p-3 is twice/,
    );
    await writeFile(
      join(root, EXPORT_DIR, 'rojas.json'),
      JSON.stringify({ book: bookOf('netter'), plates: [] }),
    );
    await expect(readPlates(content, root)).rejects.toThrow(/es del libro netter, no de rojas/);
    await rm(join(root, EXPORT_DIR, 'rojas.json'));
    await expect(readPlates(content, root)).rejects.toThrow(/No se pudo leer .*rojas\.json/);
    await writeFile(join(content, 'plates/synonyms.json'), JSON.stringify({ abbreviations: [] }));
    await expect(readPlates(content, root)).rejects.toMatchObject({ kind: 'manifest' });
    await rm(join(content, 'plates/atlas-anatomia.json'));
    await expect(readPlates(content, root)).rejects.toMatchObject({ kind: 'manifest' });
  });

  it('a problem at the root of a file is named as such', async () => {
    root = await platesRoot();
    await writeFile(join(root, EXPORT_DIR, 'rojas.json'), '[]');
    await expect(readPlates(join(root, 'content'), root)).rejects.toThrow(/\(raíz\)/);
  });
});
