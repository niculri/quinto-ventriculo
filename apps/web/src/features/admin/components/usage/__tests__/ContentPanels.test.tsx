// Tests the dashboard's panels on what is used most: each row's name and place, a link only when the page exists,
// and the funnel from the invited to the activated.
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import { FEW } from '@qv/schema';
import type { UsageActivity, UsageReport } from '@qv/schema';
import { CATALOG } from '../../../../../test/fixtures/catalog';
import { activityOf, emptyReport } from '../../../../../test/fixtures/usageReport';
import {
  AtlasPanel,
  CoursesPanel,
  DecksPanel,
  FunnelPanel,
  NotesPanel,
  QuizzesPanel,
  SectionsPanel,
} from '../ContentPanels';

const inRouter = (ui: React.ReactNode) => render(<MemoryRouter>{ui}</MemoryRouter>);
const rows = () => screen.getAllByRole('listitem').map((li) => li.textContent);

describe('SectionsPanel', () => {
  it('the sections by page views, each with its students', () => {
    const activity: UsageActivity = activityOf({
      sections: [
        { section: 'notes', pageViews: 10, students: 1 },
        { section: 'anki', pageViews: 50, students: 4 },
      ],
    });
    inRouter(<SectionsPanel activity={activity} />);
    expect(rows()).toEqual(['Anki504 alumnos', 'Apuntes101 alumno']);
  });
});

describe('CoursesPanel', () => {
  it('a course of the catalog is a link by its name; one that is not stays as its slug, without a link', () => {
    const activity = activityOf({
      courses: [
        { courseSlug: 'biologia-celular', pageViews: 30, students: 5 },
        { courseSlug: 'ramo-borrado', pageViews: 5, students: 2 },
      ],
    });
    inRouter(<CoursesPanel activity={activity} catalog={CATALOG} />);
    expect(screen.getByRole('link', { name: 'Biología celular' })).toHaveAttribute(
      'href',
      '/semesters/2/courses/biologia-celular',
    );
    expect(screen.getByText('ramo-borrado')).toBeInTheDocument();
    expect(screen.getAllByRole('link')).toHaveLength(1);
  });
});

describe('DecksPanel', () => {
  it('a deck of the catalog with its course and a link; an unknown one by its id, without a place or a link', () => {
    const report = emptyReport({
      decks: [
        { deckId: '20', students: 3, answers: 40, newCards: 1 },
        { deckId: '999', students: 2, answers: 10, newCards: 0 },
      ],
    });
    inRouter(<DecksPanel report={report} catalog={CATALOG} />);
    const [known, unknown] = screen.getAllByRole('listitem');
    expect(known).toHaveTextContent('Anatomía I');
    expect(within(known!).getByRole('link')).toBeInTheDocument();
    expect(within(unknown!).queryByRole('link')).toBeNull();
    expect(unknown).toHaveTextContent('102 alumnos');
  });

  it('nobody studying says so', () => {
    inRouter(<DecksPanel report={emptyReport()} catalog={CATALOG} />);
    expect(screen.getByText('Nadie estudió en los últimos 30 días.')).toBeInTheDocument();
  });
});

describe('QuizzesPanel', () => {
  it('a test with its rounds started and finished, a link to it, and a test not in the catalog as its id', () => {
    const report = emptyReport({
      quizzes: [
        { quizId: 'practica-biocel', students: 6, roundsStarted: 9, roundsFinished: 4 },
        { quizId: 'test-viejo', students: 2, roundsStarted: FEW, roundsFinished: FEW },
      ],
    });
    inRouter(<QuizzesPanel report={report} catalog={CATALOG} />);
    const [known, unknown] = screen.getAllByRole('listitem');
    expect(within(known!).getByRole('link', { name: 'Práctica de Biocel' })).toHaveAttribute(
      'href',
      '/semesters/2/courses/biologia-celular/tests/certamen-2/practica',
    );
    expect(known).toHaveTextContent('94 terminadas');
    expect(unknown).toHaveTextContent('test-viejo');
    expect(unknown).toHaveTextContent('00 terminadas');
    expect(within(unknown!).queryByRole('link')).toBeNull();
  });
});

describe('NotesPanel', () => {
  it('only the notes among the most opened, a link to each, and the unknown ones as their slug', () => {
    const report = emptyReport({
      opens: {
        totals: {
          today: { notes: 0, decks: 0, quizzes: 0, searches: 0 },
          last7: { notes: 0, decks: 0, quizzes: 0, searches: 0 },
          last30: { notes: 0, decks: 0, quizzes: 0, searches: 0 },
        },
        days: [],
        top: [
          { kind: 'note', id: '11-traduccion', opens: 25 },
          { kind: 'deck', id: '20', opens: 90 },
          { kind: 'note', id: 'apunte-borrado', opens: 3 },
        ],
        searches: [],
      },
    });
    inRouter(<NotesPanel report={report} catalog={CATALOG} />);
    expect(rows()).toEqual(['TraducciónBiología celular25', 'apunte-borrado3']);
    expect(screen.getByRole('link', { name: 'Traducción' })).toHaveAttribute(
      'href',
      '/semesters/2/courses/biologia-celular/notes/11-traduccion',
    );
  });

  it('without opens counted, the list is empty', () => {
    inRouter(<NotesPanel report={emptyReport()} catalog={CATALOG} />);
    expect(screen.getByText('Sin aperturas contadas en los últimos 30 días.')).toBeInTheDocument();
  });
});

describe('AtlasPanel', () => {
  it('searches, plates and students in 7 and 30 days', () => {
    const report: UsageReport = emptyReport({
      atlas: {
        last7: { searches: 1, platesOpened: 2, students: 3 },
        last30: { searches: 4, platesOpened: 5000, students: 6 },
      },
    });
    render(<AtlasPanel report={report} />);
    const cells = (name: RegExp) =>
      within(screen.getByRole('row', { name }))
        .getAllByRole('cell')
        .map((c) => c.textContent);
    expect(cells(/Búsquedas/)).toEqual(['1', '4']);
    expect(cells(/Láminas abiertas/)).toEqual(['2', '5.000']);
    expect(cells(/Alumnos/)).toEqual(['3', '6']);
  });

  it('without the figures, it says there is no data', () => {
    render(<AtlasPanel report={emptyReport()} />);
    expect(screen.getByText('Sin datos del atlas.')).toBeInTheDocument();
  });
});

describe('FunnelPanel', () => {
  const report = emptyReport({
    invited: { signedIn: 30, never: 10 },
    activation: { eligible: 20, activated: 10, notActivated: 10, percent: 50 },
  });

  it('for an invited-only site: the invited, those who came in and those activated, each as a share of the first', () => {
    inRouter(<FunnelPanel report={report} accounts={null} />);
    expect(rows()).toEqual([
      'Invitados40100% del primero',
      'Entraron al sitio3075% del primero',
      'Se activaron (estudiaron a tiempo)1025% del primero',
    ]);
  });

  it('for a site open to the domain it starts from the accounts and skips the step of those who came in', () => {
    inRouter(<FunnelPanel report={report} accounts={50} />);
    expect(rows()).toEqual([
      'Cuentas creadas50100% del primero',
      'Se activaron (estudiaron a tiempo)1020% del primero',
    ]);
  });

  it('a count that is not exact counts as 0, and with no first step there are no shares', () => {
    const few = emptyReport({
      invited: { signedIn: FEW, never: FEW },
      activation: { eligible: 0, activated: null, notActivated: null, percent: null },
    });
    inRouter(<FunnelPanel report={few} accounts={null} />);
    expect(rows()).toEqual([
      'Invitados0',
      'Entraron al sitio0',
      'Se activaron (estudiaron a tiempo)0',
    ]);
  });
});
