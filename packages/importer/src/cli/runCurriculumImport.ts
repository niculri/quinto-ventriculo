// `npm run import -- --only-curriculum`: the degree's curriculum to the dry-run folder, the draft or the site in AWS.
import { readCurriculum } from '../curriculum/readCurriculum';
import { cloudConfigFromEnv, draftReviewUrl } from '../targets/cloudConfig';
import { contentDatabase } from '../targets/contentDatabase';
import { PieceTarget, piecesConfigFromEnv } from '../targets/pieces';
import { saveCurriculumToDatabase, saveCurriculumToFolder } from '../targets/curriculum';

export function curriculumSummary(courses: number, changed: boolean): string {
  return `Malla: ${String(courses)} ramos, ${changed ? 'con cambios' : 'igual a la que estaba'}.`;
}

export async function runCurriculumImport(
  target: 'folder' | 'draft' | 'aws',
  paths: { content: string; output: string },
): Promise<void> {
  const built = await readCurriculum(paths.content);
  const courses = built.curriculum.courses.length;
  if (target === 'folder') {
    console.log(curriculumSummary(courses, await saveCurriculumToFolder(paths.output, built)));
    return;
  }
  if (target === 'aws') {
    const site = PieceTarget.fromConfig(piecesConfigFromEnv(process.env));
    console.log(curriculumSummary(courses, await site.saveCurriculum(built.curriculum)));
    return;
  }
  const draft = contentDatabase(cloudConfigFromEnv(process.env), 'draft');
  console.log(curriculumSummary(courses, await saveCurriculumToDatabase(draft, built)));
  console.log(`Revisa y publica en ${draftReviewUrl(process.env)}`);
}
