// The options in the gymkana's «Modo Anki»: its assessment's new cards a day and priorities, saved as the assessment's
// setting and seen the same on the assessment's Anki page; while the plan loads, when saving fails and in the draft.
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { adminKey } from '@qv/schema/http';
import { dateOfDay } from '@qv/study';
import { GYM_CATALOG, GYM_DECK, GYM_PAGE, gymkanaApi } from '../../../test/fixtures/gymkana';
import { renderApp } from '../../../test/render';
import { localAdminRepository } from '../../admin/api/repository';
import { localStudyRepository, PrioritiesUnavailableError } from '../../progress/api/repository';
import { roughToday } from '../../progress/queries';

const ASSESSMENT_DECK = '31';
const ASSESSMENT_ANKI = '/semesters/2/courses/anatomia-2/anki/certamen-2';
const OPTIONS = { name: 'Opciones' };

/** The gymkana's catalog with the assessment's cards by priority: two of 1 and one of 3, as its stations. */
function withPriorities() {
  const catalog = structuredClone(GYM_CATALOG);
  for (const d of catalog.anki.decks) {
    if (d.id === ASSESSMENT_DECK || d.id === GYM_DECK) d.priorityCards = [2, 0, 1];
  }
  return catalog;
}

async function student() {
  const study = localStudyRepository(null, { welcomeSeen: true });
  await study.setDeckActivations([{ deckId: GYM_DECK, active: true }]);
  return study;
}

const api = () => gymkanaApi({ catalog: async () => withPriorities() });
const number = (where: HTMLElement) => within(where).getByRole('spinbutton');
const p3 = (where: HTMLElement) => within(where).getByRole('switch', { name: 'Prioridad 3' });

afterEach(() => localStorage.removeItem('qv-admin-mode'));

describe('the gymkana’s options', () => {
  it('change the assessment’s setting, which its Anki page shows the same', async () => {
    const user = userEvent.setup();
    const study = await student();
    const { router } = renderApp(GYM_PAGE, { api: api(), study });
    const options = await screen.findByRole('region', OPTIONS);
    expect(options).toHaveTextContent(
      'Valen para todo Certamen 2, con sus clases y la gymkana: lo que cambies aquí cambia también en la página del certamen en Anki, donde además se elige la fecha de la prueba.',
    );
    expect(
      within(options).getByRole('link', { name: 'la página del certamen en Anki' }),
    ).toHaveAttribute('href', ASSESSMENT_ANKI);
    await waitFor(() => expect(number(options)).toBeEnabled());
    expect(number(options)).toHaveValue(20);
    expect(
      within(options).getByText('Si no lo cambias, son 20.', { ignore: '[aria-hidden]' }),
    ).toBeInTheDocument();
    // The gymkana's today, right above, follows the same setting.
    const today = screen.getByRole('group', { name: 'Hoy en la gymkana' });
    await waitFor(() => expect(today).toHaveTextContent(/Hoy: 3 nuevas/));

    expect(p3(options)).not.toBeChecked();
    await user.click(p3(options));
    await waitFor(async () =>
      expect(await study.assessmentSettings()).toEqual([
        expect.objectContaining({ deckId: ASSESSMENT_DECK, priorities: [1, 2, 3] }),
      ]),
    );
    await user.clear(number(options));
    await user.type(number(options), '1{Enter}');
    await waitFor(async () =>
      expect(await study.assessmentSettings()).toEqual([
        expect.objectContaining({ deckId: ASSESSMENT_DECK, newPerDay: 1, priorities: [1, 2, 3] }),
      ]),
    );
    await waitFor(() => expect(today).toHaveTextContent(/Hoy: 1 nueva\b/));

    await act(() => router.navigate(ASSESSMENT_ANKI));
    const page = await screen.findByRole('region', { name: 'Opciones de Certamen 2' });
    await waitFor(() => expect(number(page)).toHaveValue(1));
    expect(p3(page)).toBeChecked();
  });

  it('what the assessment’s page saved shows on the gymkana; a date computes the number and locks it', async () => {
    const study = await student();
    await study.saveAssessmentSetting({
      deckId: ASSESSMENT_DECK,
      newPerDay: 4,
      examDate: dateOfDay(roughToday() + 40),
    });
    renderApp(GYM_PAGE, { api: api(), study });
    const options = await screen.findByRole('region', OPTIONS);
    await waitFor(() =>
      expect(
        within(options).getByText(
          'Lo calcula el sitio con tu fecha. Si la sacas, vuelve a ser 4.',
          {
            ignore: '[aria-hidden]',
          },
        ),
      ).toBeInTheDocument(),
    );
    expect(number(options)).toBeDisabled();
    expect(within(options).queryByRole('textbox')).toBeNull();
  });

  it('keeps its place while the plan loads, with nothing to change yet', async () => {
    const study = await student();
    study.answeredDecks = () => new Promise(() => {});
    renderApp(GYM_PAGE, { api: api(), study });
    const options = await screen.findByRole('region', OPTIONS);
    expect(number(options)).toBeDisabled();
    expect(p3(options)).toBeDisabled();
  });

  it('says when it cannot save, also when the priorities cannot be saved yet', async () => {
    const user = userEvent.setup();
    const study = await student();
    study.saveAssessmentSetting = () => Promise.reject(new PrioritiesUnavailableError());
    const first = renderApp(GYM_PAGE, { api: api(), study });
    let options = await screen.findByRole('region', OPTIONS);
    await waitFor(() => expect(p3(options)).toBeEnabled());
    await user.click(p3(options));
    expect(await within(options).findByRole('alert')).toHaveTextContent(
      'Tu elección de prioridades todavía no se puede guardar',
    );
    expect(p3(options)).not.toBeChecked();
    first.unmount();

    study.saveAssessmentSetting = () => Promise.reject(new Error('red'));
    renderApp(GYM_PAGE, { api: api(), study });
    options = await screen.findByRole('region', OPTIONS);
    await waitFor(() => expect(number(options)).toBeEnabled());
    await user.clear(number(options));
    await user.type(number(options), '9{Enter}');
    expect(await within(options).findByRole('alert')).toHaveTextContent(
      'No se pudo guardar. Revisa tu conexión e inténtalo de nuevo.',
    );
  });

  it('a gymkana only the draft has shows no options', async () => {
    localStorage.setItem('qv-admin-mode', 'admin');
    const catalog = {
      ...withPriorities(),
      adminOnly: { [adminKey('deck', GYM_DECK)]: ['draft' as const] },
    };
    renderApp(GYM_PAGE, {
      study: await student(),
      admin: localAdminRepository({ admin: true }),
      adminApi: gymkanaApi({ catalog: async () => catalog }),
    });
    expect(await screen.findByRole('group', { name: 'Hoy en la gymkana' })).toBeInTheDocument();
    expect(screen.queryByRole('region', OPTIONS)).toBeNull();
  });
});
