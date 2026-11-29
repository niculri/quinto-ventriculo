// What a test's manifest entry replaces or adds: a section's texts, a question's explanation, and each question's unit.
import type { ImportedQuiz, QuizUnit } from '@qv/schema';
import { ImportError } from '../ImportError';
import type { QuizEntry } from './entry';
import type { QuizState } from './figures';
import { where } from './figures';
import { inlineHtml } from './inline';

type Sections = ImportedQuiz['sections'];

function fail(state: QuizState, message: string): never {
  throw new ImportError('material', where(state, message));
}

const listed = (ids: string[]) => `${ids.slice(0, 3).join(', ')}${ids.length > 3 ? '…' : ''}`;

/** A section's description and notice, by its id. */
export function applyManifestOverrides(state: QuizState, entry: QuizEntry, sections: Sections) {
  for (const [id, o] of Object.entries(entry.sections ?? {})) {
    const s = sections.find((x) => x.id === id);
    if (!s) fail(state, `el manifiesto nombra la sección «${id}», que el test no tiene`);
    if (o.description) {
      s.description = inlineHtml(o.description.replaceAll('{n}', String(s.questionCount)));
    }
    if (o.notice === null) delete s.notice;
    else if (o.notice) s.notice = inlineHtml(o.notice);
  }
}

/** The units the manifest declares, checked: each once, each with a question, and every question with one. */
function unitsOf(state: QuizState, entry: QuizEntry, ids: string[]): Map<string, QuizUnit> | null {
  const given = Object.entries(entry.questions ?? {}).filter(([, o]) => o.unit !== undefined);
  if (!entry.units) {
    if (given.length)
      fail(state, `la pregunta «${given[0]![0]}» tiene «unit», pero el test no declara «units»`);
    return null;
  }
  const units = new Map<string, QuizUnit>();
  for (const u of entry.units) {
    if (units.has(u.id)) fail(state, `la unidad «${u.id}» está dos veces en «units»`);
    units.set(u.id, u);
  }
  for (const [id, o] of given) {
    if (!units.has(o.unit!))
      fail(state, `la pregunta «${id}» es de la unidad «${o.unit!}», que «units» no tiene`);
  }
  const without = ids.filter((id) => entry.questions?.[id]?.unit === undefined);
  if (without.length) {
    fail(
      state,
      `${without.length} pregunta(s) sin unidad (${listed(without)}): con «units», cada pregunta lleva la suya`,
    );
  }
  const used = new Set(given.map(([, o]) => o.unit!));
  const empty = [...units.keys()].filter((u) => !used.has(u));
  if (empty.length) fail(state, `la unidad «${empty[0]!}» no tiene preguntas: sácala de «units»`);
  return units;
}

/** A question's explanation and unit, by its id; each section lists the units of its questions, in their order. */
export function applyManifestQuestions(state: QuizState, entry: QuizEntry, sections: Sections) {
  const questions = new Map(
    sections.flatMap((s) => s.groups.flatMap((g) => g.questions)).map((q) => [q.id, q]),
  );
  for (const id of Object.keys(entry.questions ?? {})) {
    if (!questions.has(id))
      fail(state, `el manifiesto nombra la pregunta «${id}», que el test no tiene`);
  }
  const units = unitsOf(state, entry, [...questions.keys()]);
  for (const [id, o] of Object.entries(entry.questions ?? {})) {
    const q = questions.get(id)!;
    if (o.explanation) q.explanation = inlineHtml(o.explanation);
    if (o.unit) q.unit = o.unit;
  }
  if (!units) return;
  for (const s of sections) {
    const own = new Set(s.groups.flatMap((g) => g.questions.map((q) => q.unit)));
    s.units = [...units.values()].filter((u) => own.has(u.id));
  }
}
