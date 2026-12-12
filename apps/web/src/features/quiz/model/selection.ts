// The cover's arithmetic: which questions of a section pass the chosen groups, weeks, «Cuáles preguntas» and kind (a
// set enters whole if one of its questions does), and how many each switch adds with the other filters as they are.
import { passesOnly, withSets } from '@qv/quiz';
import type { Preferences, QuestionRecord } from '@qv/quiz';
import type { QuizQuestion, QuizSectionDetail } from '@qv/schema';

/** What the student did with each question; null while it is read (or when it could not be). */
export type Records = ReadonlyMap<string, QuestionRecord> | null;

interface Item {
  question: QuizQuestion;
  group: string;
}

const itemsOf = (detail: QuizSectionDetail): Item[] =>
  detail.groups.flatMap((g) => g.questions.map((question) => ({ question, group: g.id })));

/** The items that pass, with the rest of each one's set, a set at the place of its first one. */
function passing(items: readonly Item[], passes: (item: Item) => boolean): Item[] {
  const byId = new Map(items.map((i) => [i.question.id, i]));
  const ids = items.filter(passes).map((i) => i.question.id);
  const all = items.map(({ question: q }) => ({ id: q.id, set: q.set }));
  return withSets(ids, all).map((id) => byId.get(id)!);
}

/** Whether the filter can be counted now: «Cuáles preguntas» needs what the student did. */
export const countable = (p: Preferences, records: Records) => p.only === 'all' || records !== null;

const passesUnit = (q: QuizQuestion, p: Preferences) => !q.unit || p.units.includes(q.unit);

/** Whether the section has essays and questions with alternatives: only then can one choose the kind. */
export const mixedKinds = (detail: QuizSectionDetail) => {
  const kinds = new Set(itemsOf(detail).map((i) => i.question.kind));
  return kinds.has('essay') && kinds.has('choice');
};

/** How many of the section's questions are essays, which have no time: none, some (the cover says so) or all. */
export function essayShare(detail: QuizSectionDetail): 'none' | 'some' | 'all' {
  const items = itemsOf(detail);
  const essays = items.filter((i) => i.question.kind === 'essay').length;
  return !essays ? 'none' : essays === items.length ? 'all' : 'some';
}

/** «Cuáles preguntas» and, in a section with both kinds, the kind chosen (a short answer goes only with «Todas»). */
const passesOnlyOf = (q: QuizQuestion, p: Preferences, records: Records, mixed: boolean) =>
  passesOnly(p.only, records?.get(q.id)) && (!mixed || p.kind === 'all' || q.kind === p.kind);

/** The ids of the questions that pass every filter, in the order of the test. */
export function chosenIds(detail: QuizSectionDetail, p: Preferences, records: Records): string[] {
  const mixed = mixedKinds(detail);
  return passing(
    itemsOf(detail),
    ({ question: q, group }) =>
      p.groups.includes(group) && passesUnit(q, p) && passesOnlyOf(q, p, records, mixed),
  ).map(({ question }) => question.id);
}

const tally = (keys: readonly (string | undefined)[]) => {
  const out = new Map<string, number>();
  for (const k of keys) if (k !== undefined) out.set(k, (out.get(k) ?? 0) + 1);
  return out;
};

/** Per group, the questions it adds with the weeks and «Cuáles» as chosen. */
export function groupCounts(detail: QuizSectionDetail, p: Preferences, records: Records) {
  const mixed = mixedKinds(detail);
  return tally(
    passing(
      itemsOf(detail),
      ({ question: q }) => passesUnit(q, p) && passesOnlyOf(q, p, records, mixed),
    ).map(({ group }) => group),
  );
}

/** Per week, the questions it adds with the groups and «Cuáles» as chosen, and all it has. */
export function unitCounts(detail: QuizSectionDetail, p: Preferences, records: Records) {
  const items = itemsOf(detail);
  const mixed = mixedKinds(detail);
  return {
    within: tally(
      passing(
        items,
        ({ question: q, group }) => p.groups.includes(group) && passesOnlyOf(q, p, records, mixed),
      ).map(({ question }) => question.unit),
    ),
    totals: tally(items.map(({ question }) => question.unit)),
  };
}
