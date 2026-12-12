// Tests what «Listo por hoy» says in each case: the Extras off, nothing turned on, and the day done with or without a
// date, from a deck, an assessment and a course.

import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import type { CongratsInfo } from '@qv/study';
import { CATALOG } from '../../../../test/fixtures/catalog';
import { GYM_CATALOG, GYM_DECK, GYM_PAGE } from '../../../../test/fixtures/gymkana';
import { buildAnkiTree, hasPage } from '../../../catalog/model/tree';
import type { CourseDeckNode } from '../../../catalog/model/tree';
import { DoneToday } from '../DoneToday';
import { paths } from '../../../../shared/lib/paths';
import { CONGRATS_BASE } from '../../../../test/fixtures/congrats';
import { structure } from '../../../../test/dom';

const tree = buildAnkiTree(CATALOG);
const at = (depth: number) =>
  tree.nodes.find((n): n is CourseDeckNode => n.depth === depth && hasPage(n))!;

const PRIORITIES = { priorities: true, regions: false, sources: false };

const EXAM = {
  computed: false,
  finalReview: false,
  lastNewDay: false,
  roseTo: null,
  catchUp: null,
};

function html(info: Partial<CongratsInfo>, node = at(5), seen = false) {
  const { container } = render(
    <MemoryRouter>
      <DoneToday
        info={{ ...CONGRATS_BASE, ...info }}
        node={node}
        exit={{ to: '/deck', label: 'Mazo', button: 'Volver al mazo' }}
        hasSeen={() => seen}
        summary={<p>resumen</p>}
      />
    </MemoryRouter>,
  );
  return structure(container);
}

describe('«Listo por hoy»', () => {
  it('with new cards of priorities not chosen, from a deck and from a course', () => {
    expect(
      html({ unchosenNew: 1, unchosenBy: PRIORITIES, newLimitReached: true }),
    ).toMatchSnapshot();
    expect(
      html({ unchosenNew: 1234, unchosenBy: PRIORITIES, dueTomorrow: 2 }, at(2)),
    ).toMatchSnapshot();
  });

  it('says what leaves them out, and adds a gymkana’s regions and sources in its page', () => {
    const gymkana = buildAnkiTree(GYM_CATALOG).nodes.find(
      (n): n is CourseDeckNode => n.id === GYM_DECK,
    )!;
    const note = (unchosenBy: CongratsInfo['unchosenBy'], node = gymkana) => {
      const view = render(
        <MemoryRouter>
          <DoneToday
            info={{ ...CONGRATS_BASE, unchosenNew: 3, unchosenBy }}
            node={node}
            exit={{ to: '/deck', label: 'Mazo', button: 'Volver al mazo' }}
            hasSeen={() => false}
            summary={null}
          />
        </MemoryRouter>,
      );
      const p = screen.getByText(/que no elegiste/);
      const out = [p.textContent, p.querySelector('a')?.getAttribute('href')];
      view.unmount();
      return out;
    };
    expect(note({ priorities: false, regions: true, sources: false })).toEqual([
      'Quedan 3 tarjetas nuevas de regiones que no elegiste. Puedes sumarlas en la gymkana.',
      GYM_PAGE,
    ]);
    expect(note({ priorities: true, regions: false, sources: true })).toEqual([
      'Quedan 3 tarjetas nuevas de prioridades o fuentes que no elegiste. Puedes sumarlas en la gymkana.',
      GYM_PAGE,
    ]);
    expect(note({ priorities: true, regions: true, sources: true })[0]).toBe(
      'Quedan 3 tarjetas nuevas de prioridades, regiones o fuentes que no elegiste. Puedes sumarlas en la gymkana.',
    );
    expect(note(PRIORITIES)).toEqual([
      'Quedan 3 tarjetas nuevas de prioridades que no elegiste. Puedes sumarlas en Certamen 2.',
      '/semesters/2/courses/anatomia-2/anki/certamen-2',
    ]);
    // An assessment without a gymkana: to the assessment's page.
    const [text, href] = note({ priorities: false, regions: true, sources: false }, at(5));
    expect(text).toMatch(/de regiones que no elegiste\. Puedes sumarlas en Certamen 1\.$/);
    expect(href).toBe(paths.deck(at(3).ref));
  });

  it('with nothing turned on, with and without the next learning card', () => {
    expect(
      html({ nothingActive: true, learnMessage: 'La próxima en 5 minutos.' }),
    ).toMatchSnapshot();
    expect(html({ nothingActive: true }, at(2))).toMatchSnapshot();
  });

  it('done for the day, without a date', () => {
    expect(html({})).toMatchSnapshot();
    expect(
      html({ newLimitReached: true, buried: true, inactiveNew: 3 }, at(5), true),
    ).toMatchSnapshot();
    expect(html({ newLimitReached: true, dueTomorrow: 4 }, at(2), true)).toMatchSnapshot();
  });

  it('done for the day, with a date', () => {
    const catchUp = { overdue: 12, perDay: 4, days: 3 };
    expect(
      html({ newLimitReached: true, exam: { ...EXAM, finalReview: true, roseTo: 9, catchUp } }),
    ).toMatchSnapshot();
    expect(html({ buried: true, exam: { ...EXAM, lastNewDay: true } })).toMatchSnapshot();
    expect(
      html({ newLimitReached: true, exam: { ...EXAM, computed: true } }, at(3), true),
    ).toMatchSnapshot();
  });
});

describe('the final reviews «Listo por hoy» offers', () => {
  const done = (
    node: CourseDeckNode,
    seen: (id: string) => boolean,
    info: Partial<CongratsInfo> = {},
  ) =>
    render(
      <MemoryRouter>
        <DoneToday
          info={{ ...CONGRATS_BASE, ...info }}
          node={node}
          exit={{ to: '/deck', label: 'Mazo', button: 'Volver al mazo' }}
          hasSeen={seen}
          summary={null}
        />
      </MemoryRouter>,
    );
  const reviews = () =>
    screen.queryAllByRole('link', { name: /^Repasar/ }).map((a) => a.textContent);

  it('from a course with two assessments seen, one for each, named', () => {
    const catalog = structuredClone(CATALOG);
    const first = catalog.anki.decks.find((d) => d.id === '4')!;
    catalog.anki.decks.push({
      ...first,
      id: '30',
      name: first.name.replace('Certamen 1', 'Certamen 2'),
    });
    const course = buildAnkiTree(catalog).nodes.find(
      (n): n is CourseDeckNode => n.depth === 2 && hasPage(n),
    )!;
    done(course, () => true);
    expect(reviews()).toEqual([
      'Repasar Certamen 1, sin cambiar fechas',
      'Repasar Certamen 2, sin cambiar fechas',
    ]);
    expect(screen.getAllByRole('link', { name: /^Repasar/ })[1]).toHaveAttribute(
      'href',
      '/semesters/1/courses/anatomia-1/anki/certamen-2/review',
    );
  });

  it('only those already seen; with one, it is not named', () => {
    done(at(2), (id) => id === '4');
    expect(reviews()).toEqual(['Repasar igual, sin cambiar fechas']);
  });

  it('none from a deck with no assessment above it', () => {
    const lone = { ...at(5), parent: null } as CourseDeckNode;
    done(lone, () => true);
    expect(reviews()).toEqual([]);
  });

  it('a learning card still to come says when, also with the day done', () => {
    done(at(5), () => false, { learnMessage: 'La próxima en 5 minutos.' });
    expect(screen.getByText('La próxima en 5 minutos.')).toBeInTheDocument();
  });
});
