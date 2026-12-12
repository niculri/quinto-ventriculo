// The questions that go together («conjunto»): in one file of a section, one after another and at least two, and, once
// the manifest gives the weeks, of one week and one kind, since a round takes them whole.
import type { ImportedQuiz } from '@qv/schema';
import { ImportError } from '../ImportError';
import type { QuizState } from './figures';
import { where } from './figures';
import { QUESTION_ID } from './ids';

interface Raw {
  file: string;
  section: string | null;
  data: unknown;
}

/** The question's set, when it is a valid one (a wrong one is the shape's error). */
const setOf = (q: unknown) => {
  const s = (q as { conjunto?: unknown } | null)?.conjunto;
  return typeof s === 'string' && QUESTION_ID.test(s) ? s : undefined;
};

/** Where each set of one section is: its file, and whether its questions were one after another. */
function sectionErrors(groups: readonly Raw[]): string[] {
  const E: string[] = [];
  const fileOf = new Map<string, string>();
  for (const g of groups) {
    const P = (g.data as { preguntas?: unknown } | null)?.preguntas;
    const sets = Array.isArray(P) ? P.map(setOf) : [];
    const sizes = new Map<string, number>();
    sets.forEach((s, i) => {
      if (s === undefined) return;
      const other = fileOf.get(s);
      if (other && other !== g.file)
        E.push(
          `el conjunto «${s}» está en ${other} y en ${g.file}: sus preguntas van en un mismo archivo`,
        );
      else if (sizes.has(s) && sets[i - 1] !== s)
        E.push(`${g.file} #${i + 1}: las preguntas del conjunto «${s}» van seguidas`);
      fileOf.set(s, g.file);
      sizes.set(s, (sizes.get(s) ?? 0) + 1);
    });
    for (const [s, n] of sizes)
      if (n < 2) E.push(`${g.file}: el conjunto «${s}» tiene una sola pregunta`);
  }
  return E;
}

/** The sets of every section, each section apart: its set ids are its own. */
export function setErrors(groups: readonly Raw[]): string[] {
  const sections = new Set(groups.map((g) => g.section));
  return [...sections].flatMap((s) => sectionErrors(groups.filter((g) => g.section === s)));
}

type Question = ImportedQuiz['sections'][number]['groups'][number]['questions'][number];

const splitOf = (first: Question, q: Question) =>
  first.unit !== q.unit
    ? `de semanas distintas (${first.unit ?? 'sin semana'} y ${q.unit ?? 'sin semana'})`
    : (first.kind === 'essay') !== (q.kind === 'essay')
      ? 'de desarrollo y de otro tipo'
      : null;

/** A set goes in one week and is all essays or none: the cover's week and kind filters take it whole. */
export function failOnSplitSets(state: QuizState, sections: ImportedQuiz['sections']): void {
  for (const section of sections) {
    const firsts = new Map<string, Question>();
    for (const q of section.groups.flatMap((g) => g.questions)) {
      if (!q.set) continue;
      const first = firsts.get(q.set) ?? q;
      firsts.set(q.set, first);
      const problem = splitOf(first, q);
      if (problem)
        throw new ImportError(
          'material',
          where(
            state,
            `las preguntas del conjunto «${q.set}» son ${problem}: un conjunto sale entero`,
          ),
        );
    }
  }
}
