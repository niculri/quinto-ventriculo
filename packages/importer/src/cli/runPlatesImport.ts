// `npm run import -- --only-plates`: «Atlas anatomía» to the dry-run folder or to the draft.
import { buildPlates } from '../plates/buildPlates';
import { readPlates } from '../plates/readPlates';
import type { PlatesReport } from '../plates/types';
import { CloudPlates } from '../targets/CloudPlates';
import { cloudConfigFromEnv, draftReviewUrl } from '../targets/cloudConfig';
import { FolderPlates } from '../targets/FolderPlates';
import { piecesConfigFromEnv } from '../targets/pieces';

export interface PlatesImportPaths {
  content: string;
  root: string;
  output: string;
}

export function platesSummary(total: number, r: PlatesReport, seconds: number): string {
  return [
    `${total} láminas: ${r.changed.length} con cambios, ${r.unchanged} iguales, ${r.removed} quitadas` +
      (r.booksRemoved ? ` (y ${r.booksRemoved} libros)` : '') +
      '.',
    `Libros y vocabulario: ${r.catalogChanged ? 'con cambios' : 'iguales'}; términos al día: ${r.termsRefreshed}.`,
    `Imágenes: ${r.mediaUploaded} subidas, ${r.mediaExisting} ya estaban.`,
    `Listo en ${seconds.toFixed(1)} s.`,
  ].join('\n');
}

export async function runPlatesImport(
  target: 'folder' | 'draft' | 'aws',
  paths: PlatesImportPaths,
) {
  const started = Date.now();
  const built = await buildPlates(await readPlates(paths.content, paths.root));
  const report =
    target === 'draft'
      ? await CloudPlates.fromConfig(cloudConfigFromEnv(process.env), 'draft').save(
          built.bundle,
          built.media,
        )
      : target === 'aws'
        ? await CloudPlates.fromPiecesConfig(piecesConfigFromEnv(process.env)).save(
            built.bundle,
            built.media,
          )
        : await new FolderPlates(paths.output).save(built.bundle, built.media);
  console.log(platesSummary(built.bundle.plates.length, report, (Date.now() - started) / 1000));
  if (target === 'draft') console.log(`Revisa y publica en ${draftReviewUrl(process.env)}`);
}
