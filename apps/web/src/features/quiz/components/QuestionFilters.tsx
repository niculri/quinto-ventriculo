// Which questions: the groups of the section (certámenes, classes…) and, when its questions have one, the weeks,
// each with a switch and how many questions it adds with the other filters as chosen.
import type { Preferences } from '@qv/quiz';
import type { QuizSectionDetail, QuizSectionSummary } from '@qv/schema';
import { FilterList } from '../../../shared/ui/FilterList';
import { plainText } from '../model/cover';
import { countable, groupCounts, unitCounts } from '../model/selection';
import type { Records } from '../model/selection';
import { questionFiltersStrings as s } from './strings/QuestionFilters.strings';
import { Html } from './Html';

/** Whether the section has anything to filter: more than one group or more than one week. */
export const hasFilters = (section: QuizSectionSummary) =>
  section.groups.length > 1 || (section.units?.length ?? 0) > 1;

export function QuestionFilters({
  section,
  detail,
  preferences,
  records,
  onChoose,
}: {
  section: QuizSectionSummary;
  detail: QuizSectionDetail;
  preferences: Preferences;
  records: Records;
  onChoose: (p: Preferences) => void;
}) {
  // Without what the student did, the numbers are those of all the questions.
  const p: Preferences = countable(preferences, records)
    ? preferences
    : { ...preferences, only: 'all' };
  const inGroups = groupCounts(detail, p, records);
  const units = unitCounts(detail, p, records);
  return (
    <>
      {section.groups.length > 1 ? (
        <FilterList
          className=""
          title={section.groupsTitle}
          options={section.groups.map((g) => ({
            value: g.id,
            label: <Html html={g.name} />,
            name: plainText(g.name),
            ...(g.topic ? { hint: <Html html={g.topic} /> } : {}),
            count: inGroups.get(g.id) ?? 0,
            total: g.questionCount,
          }))}
          chosen={preferences.groups}
          countLabel={s.questionsOf}
          countUnder
          onChange={(groups) => onChoose({ ...preferences, groups })}
        />
      ) : null}
      {section.units && section.units.length > 1 ? (
        <FilterList
          className={section.groups.length > 1 ? 'mt-6' : ''}
          title={s.units}
          options={section.units.map((u) => ({
            value: u.id,
            label: u.title,
            name: u.title,
            count: units.within.get(u.id) ?? 0,
            total: units.totals.get(u.id) ?? 0,
          }))}
          chosen={preferences.units}
          countLabel={s.questionsOf}
          countUnder
          onChange={(chosen) => onChoose({ ...preferences, units: chosen })}
        />
      ) : null}
    </>
  );
}
