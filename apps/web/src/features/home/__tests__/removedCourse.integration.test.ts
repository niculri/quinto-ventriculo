// Tests that a course taken out of «Tus ramos» leaves «Hoy» and the first steps too, though it still has a week on,
// and that adding it back brings it to «Hoy» again with nothing of the student's lost.
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { chooseIn } from '../../../test/dom';
import { fullAnkiStudy } from '../../../test/fakes/repositories';
import { renderApp } from '../../../test/render';

afterEach(() => window.localStorage.clear());

const NOTHING_ON = /Todavía no activas nada/;

describe('a course taken out of «Tus ramos»', () => {
  it('leaves «Hoy» at once and on the next visit, and comes back when added again', async () => {
    const study = fullAnkiStudy();
    const first = renderApp('/home', { study });
    const today = await screen.findByRole('region', { name: 'Hoy' });
    await within(today).findByRole('link', { name: /Anatomía I/ });
    const mine = screen.getByRole('region', { name: 'Tus ramos' });

    await userEvent.click(
      within(mine).getByRole('button', { name: 'Quitar Anatomía I de tus ramos' }),
    );
    await waitFor(() =>
      expect(within(today).queryByRole('link', { name: /Anatomía I/ })).toBeNull(),
    );
    expect(within(today).getByText(NOTHING_ON)).toBeInTheDocument();
    await waitFor(async () =>
      expect((await study.preferences())?.removedCourses).toEqual(['anatomia-1']),
    );
    first.unmount();

    renderApp('/home', { study });
    const again = await screen.findByRole('region', { name: 'Hoy' });
    expect(within(again).getByText(NOTHING_ON)).toBeInTheDocument();
    const steps = screen.getByRole('region', { name: 'Primeros pasos' });
    expect(steps.textContent).toContain('Activa lo que estás viendo en clases (pendiente)');
    expect((await study.deckActivations()).some((a) => a.deckId === '5' && a.active)).toBe(true);

    await chooseIn(
      within(screen.getByRole('region', { name: 'Tus ramos' })).getByRole('button', {
        name: /Agregar un ramo de otro semestre/,
      }),
      'Anatomía I · 1° Semestre',
    );
    expect(await within(again).findByRole('link', { name: /Anatomía I/ })).toBeInTheDocument();
  });

  it('comes back to «Tus ramos» when the student turns on one of its decks', async () => {
    const study = fullAnkiStudy();
    await study.savePreferences({ removedCourses: { add: ['anatomia-1'], remove: [] } });
    await study.setDeckActivations([{ deckId: '5', active: false }]);
    renderApp('/semesters/1/courses/anatomia-1/anki/certamen-1', { study });
    const toggle = await screen.findByRole('switch', { name: /S1 - Semana de prueba/ });
    await userEvent.click(toggle);
    await waitFor(async () => expect((await study.preferences())?.removedCourses).toEqual([]));
  });
});
