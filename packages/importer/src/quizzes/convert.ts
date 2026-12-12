// Converts a test made with the pauta-a-test skill (test.json and its question files) into the published test, with
// the same rules and texts as the skill's modelo.py and page.
import { resolve } from 'node:path';
import { ImportedQuiz, QUIZ_RESERVED_SECTION_IDS } from '@qv/schema';
import type { Assessment, QuizTheme } from '@qv/schema';
import { ImportError } from '../ImportError';
import type { ProcessedImage } from '../media/images';
import type { QuizImageProcessor, QuizState } from './figures';
import { where } from './figures';
import { defaultQuizId } from './ids';
import { inlineHtml, textOk } from './inline';
import type { QuizEntry } from './entry';
import { loadTest } from './load';
import { applyManifestOverrides, applyManifestQuestions } from './overrides';
import { validateTest } from './schema';
import { convertSections } from './sections';
import { failOnSplitSets } from './sets';
import { QUIZ_THEMES, customTheme } from './themes';

export type { QuizEntry } from './entry';

export interface ConvertedQuiz {
  quiz: Omit<ImportedQuiz, 'hash' | 'updatedAt'>;
  media: Map<string, ProcessedImage>;
  warnings: string[];
}

type Sections = ImportedQuiz['sections'];

function failOnPositionalIds(state: QuizState, entry: QuizEntry): void {
  const { positional } = state;
  if (!positional.length || entry.allowPositionalIds) return;
  throw new ImportError(
    'material',
    where(
      state,
      `${positional.length} pregunta(s) sin id estable (${positional.slice(0, 3).join(', ')}` +
        `${positional.length > 3 ? '…' : ''}): su id sería su lugar en el grupo, y agregar o quitar una ` +
        'pregunta antes correría el avance de los alumnos a otra. Dale a cada una un "id" en el test (o una ' +
        'etiqueta de fuente al inicio de su "nota", «[D-p02-04] …»), o pon "allowPositionalIds": true en su ' +
        'entrada de content/tests/ si el test solo crecerá al final de cada grupo.',
    ),
  );
}

function failOnReservedSections(state: QuizState, sections: Sections): void {
  const taken = sections.filter((s) =>
    (QUIZ_RESERVED_SECTION_IDS as readonly string[]).includes(s.id),
  );
  if (!taken.length) return;
  throw new ImportError(
    'material',
    where(
      state,
      `la sección «${taken[0]!.id}» tiene un id que el sitio usa para otra página: cámbialo en test.json`,
    ),
  );
}

function failOnRepeatedQuestions(state: QuizState, sections: Sections): void {
  const seen = new Map<string, string>();
  for (const s of sections)
    for (const g of s.groups)
      for (const q of g.questions) {
        const other = seen.get(q.id);
        if (other) {
          throw new ImportError(
            'material',
            where(state, `la pregunta ${q.id} está repetida (${other} y ${s.id}/${g.id})`),
          );
        }
        seen.set(q.id, `${s.id}/${g.id}`);
      }
}

function themeOf(state: QuizState, tema: unknown): QuizTheme {
  const theme =
    typeof tema === 'string' || tema === undefined
      ? QUIZ_THEMES[tema ?? 'azul']
      : customTheme(tema);
  if (!theme) {
    throw new ImportError(
      'material',
      where(
        state,
        `no existe el tema «${String(tema)}» (hay: ${Object.keys(QUIZ_THEMES).join(', ')})`,
      ),
    );
  }
  return theme;
}

export async function convertQuiz(
  entry: QuizEntry,
  assessment: Assessment,
  root: string,
  processImage: QuizImageProcessor,
): Promise<ConvertedQuiz> {
  const folder = resolve(root, entry.folder);
  const { cfg, groups } = await loadTest(folder);
  const { errors, test } = validateTest(cfg, groups, folder);
  if (!test) {
    throw new ImportError(
      'material',
      `El test ${entry.folder} tiene errores:\n- ${errors.join('\n- ')}`,
    );
  }
  const state: QuizState = {
    slug: entry.slug,
    folder,
    processImage,
    media: new Map(),
    warnings: [],
    images: new Map(),
    positional: [],
    changes: entry.changes === true,
  };
  const sections = await convertSections(state, test);
  failOnPositionalIds(state, entry);
  failOnReservedSections(state, sections);
  applyManifestOverrides(state, entry, sections);
  failOnRepeatedQuestions(state, sections);
  applyManifestQuestions(state, entry, sections);
  failOnSplitSets(state, sections);
  const theme = themeOf(state, cfg.tema);

  const chrome = (value: string | null | undefined, fallback: unknown) =>
    value === null ? '' : inlineHtml(value ?? (textOk(fallback) ? fallback : ''));
  const quiz = {
    id: entry.id ?? defaultQuizId(assessment.id, entry.slug),
    slug: entry.slug,
    courseId: assessment.courseId,
    assessmentId: assessment.id,
    title: entry.title ?? (cfg.titulo as string),
    position: entry.position,
    questionCount: sections.reduce((t, s) => t + s.questionCount, 0),
    sectionCount: sections.length,
    kicker: chrome(entry.kicker, cfg.kicker),
    heading: chrome(entry.heading, cfg.encabezado),
    footer: chrome(entry.footer, cfg.pie),
    theme,
    sections,
    media: [...state.media.keys()].sort(),
  };
  ImportedQuiz.omit({ hash: true, updatedAt: true }).parse(quiz);
  return { quiz, media: state.media, warnings: state.warnings };
}
