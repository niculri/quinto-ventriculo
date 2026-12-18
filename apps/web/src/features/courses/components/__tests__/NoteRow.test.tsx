// Tests a note of an assessment's list: its link, the numbered column, and the chips to its deck (with what is left
// for today) and to its test, which only appear when the note says them.
import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { AssessmentWithNotes, NoteSummary } from '@qv/schema';
import { renderWithServices } from '../../../../test/cardsUiRender';
import { CATALOG } from '../../../../test/fixtures/catalog';
import { buildAnkiTree } from '../../../catalog/model/tree';
import { NoteRow } from '../NoteRow';

const tree = buildAnkiTree(CATALOG);
const course = { id: 'anatomia-1', semester: 1 };
const week = tree.byId.get('5')!;

const assessment: AssessmentWithNotes = {
  ...CATALOG.semesters[0]!.courses[0]!.assessments[0]!,
  quizzes: [
    {
      id: 'practica',
      slug: 'practica',
      courseId: 'anatomia-1',
      assessmentId: 'anatomia-1/certamen-1',
      title: 'Práctica',
      position: 1,
      questionCount: 4,
      sectionCount: 1,
      updatedAt: '2026-10-31T12:00:00.000Z',
    },
  ],
};

const note = (over: Partial<NoteSummary> = {}): NoteSummary => ({
  id: 'AP-A1-S1-01',
  slug: '01-columna',
  courseId: 'anatomia-1',
  assessmentId: 'anatomia-1/certamen-1',
  kind: 'lecture',
  title: 'Columna vertebral',
  position: 1,
  updatedAt: '2026-10-30T12:00:00.000Z',
  ...over,
});

function row(n: NoteSummary, numbered: boolean, left = 0) {
  return renderWithServices(
    <ul>
      <NoteRow
        course={course}
        assessment={assessment}
        note={n}
        tree={tree}
        counts={left ? new Map([[week.id, { new: left, learning: 0, review: 0 }]]) : undefined}
        numbered={numbered}
      />
    </ul>,
  );
}

describe('NoteRow', () => {
  it('a note with no practice is only its link, with its number when the block is numbered', () => {
    row(note({ header: { number: '3', term: 'spring', lecturer: 'Docente', year: 2026 } }), true);
    const item = screen.getByRole('listitem');
    expect(within(item).getByRole('link')).toHaveAttribute(
      'href',
      '/semesters/1/courses/anatomia-1/notes/01-columna',
    );
    expect(item).toHaveTextContent('3');
    expect(within(item).getAllByRole('link')).toHaveLength(1);
  });

  it('a note that is the base of a lecture says «Base» in the number column, and none when not numbered', () => {
    const base = note({
      header: { baseFor: 'la clase 8', term: 'spring', lecturer: 'Docente', year: 2026 },
    });
    const { unmount } = row(base, true);
    expect(screen.getByRole('listitem')).toHaveTextContent('Base');
    unmount();
    row(base, false);
    expect(screen.getByRole('listitem')).not.toHaveTextContent('Base');
  });

  it('with a deck and a test it offers both, and the deck says what is left for today', () => {
    row(note({ practice: { deck: week.label, quizId: 'practica' } }), true, 5);
    const item = screen.getByRole('listitem');
    const anki = within(item).getByRole('link', { name: 'Anki de Columna vertebral: 5 para hoy' });
    expect(anki).toHaveTextContent('5');
    expect(
      within(item).getByRole('link', { name: 'Test de Columna vertebral' }),
    ).toBeInTheDocument();
    expect(anki.parentElement).toHaveClass('ml-12');
  });

  it('a deck with nothing left says no number, and an unnumbered row does not leave the column free', () => {
    row(note({ practice: { deck: week.label } }), false);
    const anki = screen.getByRole('link', { name: 'Anki de Columna vertebral' });
    expect(anki).not.toHaveTextContent(/\d/);
    expect(anki.parentElement).not.toHaveClass('ml-12');
    expect(screen.queryByRole('link', { name: /^Test de/ })).toBeNull();
  });

  it('a practice that names a deck or a test the course does not have offers neither', () => {
    row(note({ practice: { deck: 'No existe', quizId: 'otro' } }), true);
    expect(screen.getAllByRole('link')).toHaveLength(1);
  });
});
