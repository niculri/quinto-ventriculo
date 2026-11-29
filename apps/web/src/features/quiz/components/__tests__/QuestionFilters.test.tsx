// Tests which questions a round takes: the groups and the weeks, each only when there is more than one, with what it
// adds of all it has.
import { render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { restorePreferences } from '@qv/quiz';
import type { Preferences } from '@qv/quiz';
import type { QuizSectionDetail, QuizSectionSummary } from '@qv/schema';
import { WEEKS_DETAIL, WEEKS_SECTION } from '../../../../test/fixtures/quizWeeks';
import { hasFilters, QuestionFilters } from '../QuestionFilters';

/** The section with only its first group, and a week of the summary that no question has. */
const ONE_GROUP: QuizSectionSummary = {
  ...WEEKS_SECTION,
  groups: WEEKS_SECTION.groups.slice(0, 1),
  units: [...WEEKS_SECTION.units!, { id: 's12', title: 'S12 · Mano' }],
};
const ONE_GROUP_DETAIL: QuizSectionDetail = {
  ...WEEKS_DETAIL,
  groups: WEEKS_DETAIL.groups.slice(0, 1),
};

function show(section: QuizSectionSummary, detail: QuizSectionDetail, preferences: Preferences) {
  const onChoose = vi.fn<(p: Preferences) => void>();
  render(
    <QuestionFilters
      section={section}
      detail={detail}
      preferences={preferences}
      records={new Map()}
      onChoose={onChoose}
    />,
  );
  return onChoose;
}

const counts = (name: string) =>
  within(screen.getByRole('group', { name }))
    .getAllByRole('listitem')
    .map((li) => li.querySelector('.sm\\:block')!.textContent);

describe('QuestionFilters', () => {
  it('a section of one group shows only its weeks; a week without questions counts none', () => {
    const all = restorePreferences(null, ['c25'], ['s09', 's10', 's11', 's12']);
    expect(hasFilters(ONE_GROUP)).toBe(true);
    show(ONE_GROUP, ONE_GROUP_DETAIL, all);
    expect(screen.getAllByRole('group')).toHaveLength(1);
    expect(screen.getByRole('group', { name: 'Semana' })).not.toHaveClass('mt-6');
    expect(counts('Semana')).toEqual(['2 preguntas', '1 pregunta', '1 pregunta', '0 preguntas']);
  });

  it('with no group chosen, each week adds none of what it has', () => {
    const none = restorePreferences(null, ['c25', 'c24'], ['s09', 's10', 's11']);
    show(WEEKS_SECTION, WEEKS_DETAIL, { ...none, groups: [] });
    expect(screen.getByRole('group', { name: 'Semana' })).toHaveClass('mt-6');
    expect(counts('Semana')).toEqual(['0 de 3 preguntas', '0 de 3 preguntas', '0 de 2 preguntas']);
  });

  it('nothing to choose with one group and one week', () => {
    expect(hasFilters({ ...ONE_GROUP, units: ONE_GROUP.units!.slice(0, 1) })).toBe(false);
  });
});
