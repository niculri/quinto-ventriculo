// An essay question of the skill (`pts` and `pauta`, a rubric of criteria with points): its rules, worded as the
// skill's validation words them, and the criteria as they are published.
import { ESSAY_CRITERION_ID, ESSAY_MAX_CRITERIA, sumsTo } from '@qv/schema/quiz';
import type { EssayCriterion } from '@qv/schema/quiz';
import { inlineHtml, textOk } from './inline';

/** A criterion as the skill writes it: `parte` groups the criteria of one part of the question. */
export interface RubricItem {
  id: string;
  parte?: string;
  c: string;
  pts: number;
}

type Add = (message: string) => void;

const hundredths = (n: number) => Math.abs(n * 100 - Math.round(n * 100)) < 1e-6;
const isPoints = (x: unknown): x is number =>
  typeof x === 'number' && Number.isFinite(x) && x > 0 && x <= 9999 && hundredths(x);
const POINTS = 'un número mayor que 0, con dos decimales como mucho';

function itemRules(x: unknown, k: number, seen: Set<string>, add: Add): number | null {
  const where = `criterio ${k + 1} de la «pauta»`;
  if (!x || typeof x !== 'object' || Array.isArray(x)) {
    add(`${where} no es un objeto`);
    return null;
  }
  const c = x as Record<string, unknown>;
  const extra = Object.keys(c).filter((key) => !['id', 'parte', 'c', 'pts'].includes(key));
  if (extra.length) add(`${where}: campos desconocidos ${extra.join(', ')}`);
  if (typeof c.id !== 'string' || !ESSAY_CRITERION_ID.test(c.id)) {
    add(`${where}: «id» inválido (minúsculas, números y «-», hasta 32)`);
  } else if (seen.has(c.id)) add(`${where}: «id» repetido: ${c.id}`);
  else seen.add(c.id);
  if ('parte' in c && !(textOk(c.parte) && c.parte.length <= 8)) {
    add(`${where}: «parte» debe ser un texto corto (hasta 8 caracteres)`);
  }
  if (!textOk(c.c)) add(`${where}: falta el texto del criterio («c»)`);
  if (!isPoints(c.pts)) add(`${where}: «pts» debe ser ${POINTS}`);
  return isPoints(c.pts) ? c.pts : null;
}

/** The rules of an essay: its worth, between 1 and 20 criteria with unique ids that add up to it, and no alternatives. */
export function rubricRules(q: Record<string, unknown>, add: Add): void {
  if (!('pauta' in q)) {
    if ('pts' in q) add('«pts» sin «pauta»: el puntaje es de una pregunta de desarrollo');
    return;
  }
  for (const key of ['o', 'ok', 'expo']) {
    if (key in q) add(`una pregunta de desarrollo («pauta») no lleva «${key}»`);
  }
  if (!isPoints(q.pts)) add(`falta el puntaje de la pregunta («pts»): ${POINTS}`);
  const list = q.pauta;
  if (!Array.isArray(list) || !list.length || list.length > ESSAY_MAX_CRITERIA) {
    add(`«pauta» debe ser una lista de 1 a ${ESSAY_MAX_CRITERIA} criterios`);
    return;
  }
  const seen = new Set<string>();
  const points = list.map((x, k) => itemRules(x, k, seen, add));
  if (isPoints(q.pts) && points.every((p) => p !== null)) {
    const total = Math.round(points.reduce((t, p) => t + p, 0) * 1000) / 1000;
    if (
      !sumsTo(
        points.map((p) => ({ points: p })),
        q.pts,
      )
    ) {
      add(`los «pts» de la «pauta» suman ${total} y la pregunta vale ${q.pts}`);
    }
  }
}

export function convertRubric(list: readonly RubricItem[]): EssayCriterion[] {
  return list.map((c) => ({
    id: c.id,
    ...(c.parte ? { part: c.parte.trim() } : {}),
    text: inlineHtml(c.c),
    points: c.pts,
  }));
}
