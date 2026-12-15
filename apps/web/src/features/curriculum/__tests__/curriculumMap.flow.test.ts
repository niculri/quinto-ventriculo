// The curriculum's map: a course and its chain, letting go of it, the area filter, «Mi avance» off, the bands' buttons,
// the notices, and the details of each kind of course with their status buttons.
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import type { Curriculum } from '@qv/schema/curriculum';
import { localStudyRepository } from '../../progress/api/repository';
import type { StudyRepository } from '../../progress/api/repository';
import { fakeApi } from '../../../test/fakes/api';
import { CATALOG } from '../../../test/fixtures/catalog';
import { CURRICULUM } from '../../../test/fixtures/curriculum';
import { renderApp } from '../../../test/render';

afterEach(() => localStorage.clear());

const career = (
  curriculum: Curriculum = CURRICULUM,
  repo: StudyRepository = localStudyRepository(null, { welcomeSeen: true, semester: 2 }),
) => {
  renderApp('/courses', {
    api: fakeApi({
      catalog: async () => ({ ...CATALOG, hasCurriculum: true }),
      curriculum: async () => curriculum,
    }),
    study: repo,
  });
  return repo;
};

/** The card of a course, found by the start of its name. */
const card = (name: string) => screen.findByRole('button', { name: new RegExp(`^${name}, `) });
const box = async (name: string) => (await card(name)).parentElement!;

describe('the map', () => {
  it('a course lights its chain; touching it again, the empty map or Escape lets it go', async () => {
    const user = userEvent.setup();
    career();
    const quimica = await card('Química');
    await user.click(quimica);
    expect(quimica).toHaveAttribute('aria-pressed', 'true');
    expect(await box('Biología celular')).not.toHaveClass('opacity-35');
    expect(await box('Inglés I')).toHaveClass('opacity-35');
    await user.click(quimica);
    expect(quimica).toHaveAttribute('aria-pressed', 'false');
    await user.click(quimica);
    await user.click(screen.getByRole('region', { name: 'Malla de la carrera' }));
    expect(quimica).toHaveAttribute('aria-pressed', 'false');
    await user.click(quimica);
    await user.keyboard('a');
    expect(quimica).toHaveAttribute('aria-pressed', 'true');
    await user.keyboard('{Escape}');
    expect(quimica).toHaveAttribute('aria-pressed', 'false');
  });

  it('Escape that closes a menu or a dialog keeps the course selected', async () => {
    const user = userEvent.setup();
    career();
    const quimica = await card('Química');
    await user.click(quimica);
    await user.click(screen.getByRole('button', { name: 'Área: Todas las áreas' }));
    expect(screen.getByRole('menu')).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(quimica).toHaveAttribute('aria-pressed', 'true');
    await user.click(screen.getByRole('button', { name: 'Ver detalle de Química' }));
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(quimica).toHaveAttribute('aria-pressed', 'true');
    await user.keyboard('{Escape}');
    expect(quimica).toHaveAttribute('aria-pressed', 'false');
  });

  it('the keyboard goes column by column: each semester’s buttons right before its courses', async () => {
    career();
    const map = await screen.findByRole('region', { name: 'Malla de la carrera' });
    await within(map).findByRole('button', { name: 'Marcar todo el Primer año como pasado' });
    const button = (name: string | RegExp) => within(map).getByRole('button', { name });
    const order = [
      button('Marcar todo el Primer año como pasado'),
      button('Marcar todo el 1.er semestre como pasado'),
      button(/^Anatomía I, /),
      button(/^Inglés I, /),
      button('Marcar todo el 2.º semestre como pasado'),
      button(/^Biología celular, /),
      button(/^Inglés II, /),
      button('Marcar todo el Segundo año como pasado'),
      button(/^Fisiología, /),
    ];
    const stops = [...map.querySelectorAll('button, a[href]')];
    const at = order.map((el) => stops.indexOf(el));
    expect(at).toEqual([...at].sort((a, b) => a - b));
    expect(at[2]).toBeLessThanOrEqual(4);
  });

  it('an area fades the courses of the others; a long name goes in smaller letters', async () => {
    const user = userEvent.setup();
    const long = 'Salud pública, epidemiología y gestión de servicios';
    career({
      ...CURRICULUM,
      courses: CURRICULUM.courses.map((c) => (c.id === 'salud-publica' ? { ...c, name: long } : c)),
    });
    await user.click(await screen.findByRole('button', { name: 'Área: Todas las áreas' }));
    await user.click(screen.getByRole('menuitemradio', { name: 'Internados' }));
    expect(await box('Química')).toHaveClass('opacity-35');
    expect(await box('Internado A')).not.toHaveClass('opacity-35');
    expect(within(await box('Química')).getByText('Química')).toHaveClass('text-[13px]');
    expect(within(await box(long)).getByText(long)).toHaveClass('text-[11px]');
  });

  it('without «Mi avance», no squares nor buttons in the bands, the hint, and details without a status', async () => {
    const user = userEvent.setup();
    career();
    await user.click(await screen.findByRole('switch', { name: 'Mi avance' }));
    expect(screen.queryByRole('button', { name: /Toca para cambiar/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Marcar todo el/ })).not.toBeInTheDocument();
    expect(screen.queryByText('Aún no')).not.toBeInTheDocument();
    expect(screen.getByText(/^Toca un ramo para ver lo que necesitas antes/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Ver detalle de Inglés I' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).queryByRole('group')).not.toBeInTheDocument();
    expect(within(dialog).getByText('1.er semestre · 2 créditos')).toBeInTheDocument();
    expect(within(dialog).getByText('Ninguno.')).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Inglés II' })).toBeInTheDocument();
  });
});

describe('the bands and the notices', () => {
  it('a year’s button passes its two semesters; a semester’s «Cursando» twice puts it back to new', async () => {
    const user = userEvent.setup();
    const repo = career();
    await user.click(
      await screen.findByRole('button', { name: 'Marcar todo el Primer año como pasado' }),
    );
    expect(screen.getByRole('status')).toHaveTextContent('Primer año: todo pasado.');
    await waitFor(async () => expect((await repo.preferences())?.completedCourses).toHaveLength(6));
    const studying = screen.getByRole('button', {
      name: 'Marcar todo el 3.er semestre como cursando',
    });
    await user.click(studying);
    expect(screen.getByRole('status')).toHaveTextContent('3.er semestre: todo cursando.');
    await user.click(screen.getByRole('button', { name: 'Cerrar el aviso' }));
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    await user.click(studying);
    expect(screen.getByRole('status')).toHaveTextContent('3.er semestre: todo nuevo.');
    await waitFor(async () => expect((await repo.preferences())?.addedCourses).toEqual([]));
  });

  it('putting back to new a course studied by default says it left «Hoy»', async () => {
    const user = userEvent.setup();
    career();
    await user.click(
      await screen.findByRole('button', { name: 'Marcar todo el 2.º semestre como cursando' }),
    );
    await user.click(
      screen.getByRole('button', { name: 'Marcar todo el 2.º semestre como cursando' }),
    );
    expect(screen.getByRole('status')).toHaveTextContent(
      '2.º semestre: todo nuevo. Salió de «Hoy» y de «Tus ramos».',
    );
  });

  it('the notice of a failed save goes away with «Entendido»', async () => {
    const user = userEvent.setup();
    const repo = localStudyRepository(null, { welcomeSeen: true, semester: 2 });
    repo.savePreferences = () => Promise.reject(new Error('offline'));
    career(CURRICULUM, repo);
    await user.click(
      await screen.findByRole('button', { name: 'Química: nuevo. Toca para cambiar' }),
    );
    const notice = 'No se pudo guardar el cambio: la malla volvió a lo último guardado.';
    expect(await screen.findByText(notice)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Entendido' }));
    expect(screen.queryByText(notice)).not.toBeInTheDocument();
  });
});

describe('the details', () => {
  it('an internship: the courses and credits it lacks, the credits it asks for and its note; Escape closes them and the course stays selected', async () => {
    const user = userEvent.setup();
    career();
    await user.click(await screen.findByRole('button', { name: 'Ver detalle de Internado A' }));
    const dialog = await screen.findByRole('dialog');
    const lacks = within(dialog).getByRole('heading', { name: 'Para tomarlo te falta' });
    expect(
      within(lacks.parentElement!)
        .getAllByRole('listitem')
        .map((li) => li.textContent),
    ).toEqual(['Fisiología', 'Farmacología', 'Salud pública', '40 créditos aprobados (llevas 0)']);
    expect(within(dialog).getByText('Pide además 40 créditos aprobados.')).toBeInTheDocument();
    expect(
      within(dialog).getByText('Los internados se ofrecen en ambos semestres.'),
    ).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Farmacología' }));
    await user.click(within(dialog).getByRole('button', { name: 'Biología celular' }));
    expect(
      within(dialog).getByText('En toda la cadena: 1 ramo antes y 5 ramos después.'),
    ).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(await card('Biología celular')).toHaveAttribute('aria-pressed', 'true');
  });

  it('its status buttons change the course; without courses marked, one without requirements waits for its semester', async () => {
    const user = userEvent.setup();
    career(CURRICULUM, localStudyRepository(null, { welcomeSeen: true, semester: 1 }));
    await user.click(await screen.findByRole('button', { name: 'Ver detalle de Anatomía I' }));
    const dialog = await screen.findByRole('dialog');
    const status = within(dialog).getByRole('group', { name: 'Tu avance en este ramo' });
    expect(within(status).getByRole('button', { name: 'Cursando' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await user.click(within(status).getByRole('button', { name: 'Nuevo' }));
    expect(within(status).getByRole('button', { name: 'Nuevo' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await user.click(within(status).getByRole('button', { name: '✓ Pasado' }));
    expect(within(dialog).getByText('Ya lo pasaste.')).toBeInTheDocument();
    await user.click(within(status).getByRole('button', { name: 'Cursando' }));
    expect(within(dialog).getByText('Lo estás cursando.')).toBeInTheDocument();
    await user.click(within(status).getByRole('button', { name: 'Nuevo' }));
    // (the notice stays behind the dialog, out of the screen reader's reach while it is open)
    expect(screen.getByRole('status', { hidden: true })).toHaveTextContent(
      'Anatomía I: nuevo. Salió de «Hoy» y de «Tus ramos».',
    );
    await user.click(within(dialog).getByRole('button', { name: 'Cerrar' }));
    await user.click(screen.getByRole('button', { name: 'Ver detalle de Salud pública' }));
    expect(
      within(await screen.findByRole('dialog')).getByText('Llegar al 3.er semestre'),
    ).toBeInTheDocument();
  });
});
