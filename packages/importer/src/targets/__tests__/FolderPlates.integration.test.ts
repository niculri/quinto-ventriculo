// The dry run of «Atlas anatomía»: plates.json and the images, written again only when something changed.
import { readFile, rm, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { buildPlates } from '../../plates/buildPlates';
import { readPlates } from '../../plates/readPlates';
import { platesRoot } from '../../test/platesFixtures';
import { FolderPlates } from '../FolderPlates';

let root = '';
afterEach(() => rm(root, { recursive: true, force: true }));

describe('FolderPlates', () => {
  it('writes everything the first time, nothing the second, and says what left', async () => {
    root = await platesRoot();
    const out = join(root, '.output');
    const built = await buildPlates(await readPlates(join(root, 'content'), root));
    const target = new FolderPlates(out);
    expect(await target.save(built.bundle, built.media)).toMatchObject({
      unchanged: 0,
      removed: 0,
      catalogChanged: true,
      mediaUploaded: 6,
    });
    const written = JSON.parse(await readFile(join(out, 'plates.json'), 'utf8')) as {
      plates: unknown[];
    };
    expect(written.plates).toHaveLength(3);
    const time = (await stat(join(out, 'plates.json'))).mtimeMs;
    const again = await target.save(built.bundle, built.media);
    expect(again).toMatchObject({
      changed: [],
      unchanged: 3,
      catalogChanged: false,
      mediaExisting: 6,
    });
    expect((await stat(join(out, 'plates.json'))).mtimeMs).toBe(time);
    const fewer = { ...built.bundle, plates: built.bundle.plates.slice(1) };
    expect(await target.save(fewer, built.media)).toMatchObject({ removed: 1, unchanged: 2 });
  });

  it('a plates.json it cannot read counts as nothing saved', async () => {
    root = await platesRoot();
    const out = join(root, '.output');
    const built = await buildPlates(await readPlates(join(root, 'content'), root));
    await new FolderPlates(out).save(built.bundle, built.media);
    const { writeFile } = await import('node:fs/promises');
    await writeFile(join(out, 'plates.json'), 'roto');
    expect((await new FolderPlates(out).save(built.bundle, built.media)).changed).toHaveLength(3);
  });
});
