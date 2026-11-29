// The cover's arithmetic: which questions of a section pass the chosen groups, weeks and «Cuáles preguntas», and how
// many each switch adds with the other filters as they are.
import { passesOnly } from '@qv/quiz';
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

/** Whether the filter can be counted now: «Cuáles preguntas» needs what the student did. */
export const countable = (p: Preferences, records: Records) => p.only === 'all' || records !== null;

const passesUnit = (q: QuizQuestion, p: Preferences) => !q.unit || p.units.includes(q.unit);

const passesOnlyOf = (q: QuizQuestion, p: Preferences, records: Records) =>
  passesOnly(p.only, records?.get(q.id));

/** The ids of the questions that pass every filter, in the order of the test. */
export function chosenIds(detail: QuizSectionDetail, p: Preferences, records: Records): string[] {
  return itemsOf(detail)
    .filter(
      ({ question: q, group }) =>
        p.groups.includes(group) && passesUnit(q, p) && passesOnlyOf(q, p, records),
    )
    .map(({ question }) => question.id);
}

const tally = (keys: readonly (string | undefined)[]) => {
  const out = new Map<string, number>();
  for (const k of keys) if (k !== undefined) out.set(k, (out.get(k) ?? 0) + 1);
  return out;
};

/** Per group, the questions it adds with the weeks and «Cuáles» as chosen. */
export function groupCounts(detail: QuizSectionDetail, p: Preferences, records: Records) {
  return tally(
    itemsOf(detail)
      .filter(({ question: q }) => passesUnit(q, p) && passesOnlyOf(q, p, records))
      .map(({ group }) => group),
  );
}

/** Per week, the questions it adds with the groups and «Cuáles» as chosen, and all it has. */
export function unitCounts(detail: QuizSectionDetail, p: Preferences, records: Records) {
  const items = itemsOf(detail);
  return {
    within: tally(
      items
        .filter(({ question: q, group }) => p.groups.includes(group) && passesOnlyOf(q, p, records))
        .map(({ question }) => question.unit),
    ),
    totals: tally(items.map(({ question }) => question.unit)),
  };
}
