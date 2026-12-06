// The dry run of «Atlas anatomía»: `<folder>/plates.json` and the images in `<folder>/media/<key>`, writing only what
// changed.
import { access, mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import type { ProcessedImage } from '../media/images';
import type { PlatesBundle, PlatesReport } from '../plates/types';
import { emptyPlatesReport } from '../plates/types';
import { planPlates } from '../sync/plan';
import type { PlatesState } from '../sync/plan';

async function exists(path: string) {
  return access(path).then(
    () => true,
    () => false,
  );
}

async function stateOf(file: string): Promise<PlatesState> {
  try {
    const before = JSON.parse(await readFile(file, 'utf8')) as PlatesBundle;
    return {
      books: Object.fromEntries(before.books.map((b) => [b.id, b.hash])),
      vocabulary: before.vocabulary.hash,
      plates: Object.fromEntries(before.plates.map((p) => [p.id, p.hash])),
    };
  } catch {
    return { books: {}, vocabulary: null, plates: {} };
  }
}

export class FolderPlates {
  constructor(private readonly folder: string) {}

  async save(bundle: PlatesBundle, media: Map<string, ProcessedImage>): Promise<PlatesReport> {
    const file = join(this.folder, 'plates.json');
    const plan = planPlates(bundle, await stateOf(file));
    const report = {
      ...emptyPlatesReport(),
      changed: plan.changed.map((p) => p.id),
      unchanged: plan.unchanged,
      removed: plan.removed.length,
      catalogChanged: plan.catalog,
    };
    for (const img of media.values()) {
      const target = join(this.folder, 'media', img.key);
      if (await exists(target)) {
        report.mediaExisting++;
        continue;
      }
      await mkdir(dirname(target), { recursive: true });
      await writeFile(target, await img.read());
      report.mediaUploaded++;
    }
    if (plan.changed.length || plan.removed.length || plan.catalog) {
      await mkdir(this.folder, { recursive: true });
      await writeFile(file, JSON.stringify(bundle));
    }
    return report;
  }
}
