// «La carrera» with a curriculum: each course as «Tus ramos» says, a change shown at once and saved a moment later,
// «Deshacer», a failed save, the details, and the list of semesters without a curriculum, decided by the catalog.
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { localStudyRepository } from '../../progress/api/repository';
import type { StudyRepository } from '../../progress/api/repository';
import { ApiRequestError } from '../../../shared/lib/api';
import type { ApiClient } from '../../../shared/lib/api';
import type { Curriculum } from '@qv/schema/curriculum';
import { fakeApi } from '../../../test/fakes/api';
import { CATALOG } from '../../../test/fixtures/catalog';
import { CURRICULUM } from '../../../test/fixtures/curriculum';
import { renderApp } from '../../../test/render';

afterEach(() => localStorage.clear());

/** What a student of the second semester is taking before changing anything. */
const SEMESTER = ['biologia-celular', 'fisica'];

const api = (curriculum: ApiClient['curriculum'] = async () => CURRICULUM) =>
  fakeApi({ catalog: async () => ({ ...CATALOG, hasCurriculum: true }), curriculum });
const study = () => localStudyRepository(null, { welcomeSeen: true, semester: 2 });
const career = (repo: StudyRepository = study()) => {
  renderApp('/courses', { api: api(), study: repo });
  return repo;
};

describe('the curriculum in «La carrera»', () => {
  it('shows every course with its status from «Tus ramos», in red what cannot be taken yet', async () => {
    career();
    expect(
      await screen.findByRole('button', {
        name: 'Física, 2.º semestre, T22 · 6 créditos. cursando',
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', {
        name: 'Química, 1.er semestre, T12 · 6 créditos. Lo puedes tomar',
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', {
        name: 'Farmacología, 3.er semestre, T32 · 6 créditos. Aún no lo puedes tomar',
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Una malla inventada para las pruebas; revisado el 02-01-2026\./),
    ).toBeInTheDocument();
  });

  it('before the preferences are read, the map without anyone’s progress', async () => {
    career({ ...study(), preferences: () => new Promise(() => {}) });
    expect(await screen.findByText(/Una malla inventada para las pruebas/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Toca para cambiar/ })).toBeNull();
  });

  it('a touch on the square changes it at once and saves it a moment later; «Deshacer» brings it back', async () => {
    const user = userEvent.setup();
    const repo = career();
    await user.click(
      await screen.findByRole('button', { name: 'Química: nuevo. Toca para cambiar' }),
    );
    expect(
      screen.getByRole('button', { name: 'Química: cursando. Toca para cambiar' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Química: cursando.');
    await waitFor(async () =>
      expect((await repo.preferences())?.takingCourses).toEqual([...SEMESTER, 'quimica']),
    );
    await user.click(screen.getByRole('button', { name: 'Deshacer' }));
    expect(
      screen.getByRole('button', { name: 'Química: nuevo. Toca para cambiar' }),
    ).toBeInTheDocument();
    await waitFor(async () => expect((await repo.preferences())?.takingCourses).toEqual(SEMESTER));
  });

  it('«Deshacer» takes back only that change, not what another device saved in the meantime', async () => {
    const user = userEvent.setup();
    const repo = career();
    await screen.findByRole('button', { name: 'Química: nuevo. Toca para cambiar' });
    // Another device marks Física passed: this page still has what it read before.
    await repo.savePreferences({ completedCourses: { add: ['fisica'], remove: [] } });
    await user.click(screen.getByRole('button', { name: 'Química: nuevo. Toca para cambiar' }));
    await waitFor(async () =>
      expect((await repo.preferences())?.takingCourses).toEqual(['biologia-celular', 'quimica']),
    );
    await user.click(screen.getByRole('button', { name: 'Deshacer' }));
    await waitFor(async () =>
      expect((await repo.preferences())?.takingCourses).toEqual(['biologia-celular']),
    );
    expect((await repo.preferences())?.completedCourses).toEqual(['fisica']);
  });

  it('«Deshacer» while that change is still saving takes it back once it is saved', async () => {
    const user = userEvent.setup();
    const local = study();
    let release = () => {};
    const held = new Promise<void>((r) => (release = r));
    let saves = 0;
    const repo: StudyRepository = {
      ...local,
      savePreferences: async (patch) => {
        saves += 1;
        if (saves === 1) await held;
        return local.savePreferences(patch);
      },
    };
    career(repo);
    await user.click(
      await screen.findByRole('button', { name: 'Química: nuevo. Toca para cambiar' }),
    );
    await waitFor(() => expect(saves).toBe(1));
    await user.click(screen.getByRole('button', { name: 'Deshacer' }));
    release();
    await waitFor(() => expect(saves).toBe(2));
    await waitFor(async () => expect((await local.preferences())?.takingCourses).toEqual(SEMESTER));
    expect(
      screen.getByRole('button', { name: 'Química: nuevo. Toca para cambiar' }),
    ).toBeInTheDocument();
  });

  it('a semester’s «✓ Pasado» marks all its courses in one save, and says which left «Hoy»', async () => {
    const user = userEvent.setup();
    const repo = career();
    await user.click(
      await screen.findByRole('button', { name: 'Marcar todo el 2.º semestre como pasado' }),
    );
    await waitFor(async () =>
      expect((await repo.preferences())?.completedCourses).toEqual([
        'biologia-celular',
        'fisica',
        'ingles-2',
      ]),
    );
    expect(screen.getByRole('status')).toHaveTextContent('2.º semestre: todo pasado.');
  });

  it('the details say what is missing and link only a course with material', async () => {
    const user = userEvent.setup();
    career();
    await user.click(await screen.findByRole('button', { name: 'Ver detalle de Farmacología' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Biología celular (lo estás cursando)')).toBeInTheDocument();
    expect(within(dialog).queryByRole('link', { name: 'Ver el ramo' })).not.toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Biología celular' }));
    expect(within(dialog).getByRole('link', { name: 'Ver el ramo' })).toHaveAttribute(
      'href',
      '/semesters/2/courses/biologia-celular',
    );
  });

  it('a failed save goes back to what was saved and says so', async () => {
    const user = userEvent.setup();
    const repo = study();
    repo.savePreferences = () => Promise.reject(new Error('offline'));
    career(repo);
    await user.click(
      await screen.findByRole('button', { name: 'Química: nuevo. Toca para cambiar' }),
    );
    expect(
      await screen.findByText(
        'No se pudo guardar el cambio: la malla volvió a lo último guardado.',
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Química: nuevo. Toca para cambiar' }),
    ).toBeInTheDocument();
  });

  it('without a curriculum published, the page is the list of semesters, and the curriculum is never asked for', async () => {
    let asked = 0;
    renderApp('/courses', {
      api: fakeApi({
        curriculum: async () => {
          asked += 1;
          return CURRICULUM;
        },
      }),
      study: study(),
    });
    expect(await screen.findByRole('region', { name: 'Semestres' })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Malla de la carrera' })).not.toBeInTheDocument();
    expect(asked).toBe(0);
  });

  it('before the catalog comes, a mark that is neither the list nor the map', async () => {
    let release = () => {};
    const held = new Promise<void>((r) => (release = r));
    renderApp('/courses', {
      api: fakeApi({
        catalog: async () => {
          await held;
          return { ...CATALOG, hasCurriculum: true };
        },
        curriculum: async () => CURRICULUM,
      }),
      study: study(),
    });
    expect(await screen.findByRole('status')).toHaveTextContent('Cargando…');
    expect(screen.queryByRole('region', { name: 'Semestres' })).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Malla de la carrera' })).not.toBeInTheDocument();
    release();
    expect(await screen.findByRole('region', { name: 'Malla de la carrera' })).toBeInTheDocument();
    expect(screen.queryByText('Cargando…')).not.toBeInTheDocument();
  });

  it('with one, its place while it loads and never the list; a failed read offers to retry', async () => {
    const user = userEvent.setup();
    const reads: { resolve: (c: Curriculum) => void; reject: (e: unknown) => void }[] = [];
    renderApp('/courses', {
      api: api(() => new Promise((resolve, reject) => reads.push({ resolve, reject }))),
      study: study(),
    });
    await waitFor(() => expect(reads).toHaveLength(1));
    expect(screen.queryByRole('region', { name: 'Semestres' })).not.toBeInTheDocument();
    reads[0]!.reject(new ApiRequestError(500, 'internal', 'Falló la lectura.'));
    await user.click(await screen.findByRole('button', { name: 'Reintentar' }));
    await waitFor(() => expect(reads).toHaveLength(2));
    reads[1]!.resolve(CURRICULUM);
    expect(await screen.findByRole('region', { name: 'Malla de la carrera' })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Semestres' })).not.toBeInTheDocument();
  });

  it('a curriculum taken off after the catalog was read: the list of semesters', async () => {
    renderApp('/courses', {
      api: api(async () => {
        throw new ApiRequestError(404, 'not_found', 'La malla no está publicada.');
      }),
      study: study(),
    });
    expect(await screen.findByRole('region', { name: 'Semestres' })).toBeInTheDocument();
  });
});
