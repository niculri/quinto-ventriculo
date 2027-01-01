// Tests the simple Anki on screen: a new student, the two-button study screen, loading and failing data, quick
// changes in a row, empty pages, the keyboard and «Opciones».

import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { QueryClient } from '@tanstack/react-query';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Catalog } from '@qv/schema';
import { WRITE_DEFAULTS } from '../../../app/queryClient';
import { fakeApi } from '../../../test/fakes/api';
import { fullAnkiStudy } from '../../../test/fakes/repositories';
import { CATALOG } from '../../../test/fixtures/catalog';
import { DECK_PATH } from '../../../test/fixtures/deck';
import { renderApp } from '../../../test/render';
import { localStudyRepository } from '../../progress/api/repository';
import type { StudyRepository } from '../../progress/api/repository';
import { cardText } from '../../../test/dom';

// Answering «Bien» sends a new card to a 10-minute step: with the real clock, from 03:50 to 04:00 the step crosses the
// 04:00 cut of the study day and the counts and labels change. The clock stands at noon.
const NOON = new Date('2026-11-10T12:00:00-03:00');
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOON);
});
afterEach(() => {
  vi.useRealTimers();
});

function student(
  over: { welcomeSeen?: boolean; fourButtons?: boolean; showAnswerTimer?: boolean } = {},
): StudyRepository {
  return localStudyRepository(null, { welcomeSeen: true, ...over });
}

const WEEK_ID = '5';
const ASSESSMENT_PATH = '/semesters/1/courses/anatomia-1/anki/certamen-1';
const COURSE_PATH = '/semesters/1/courses/anatomia-1';

async function withWeekOn(study = student()) {
  await study.setDeckActivations([{ deckId: WEEK_ID, active: true }]);
  return study;
}

describe('a student who just arrived', () => {
  it('studying with nothing turned on, the screen says what to do and links to it', async () => {
    renderApp(`${DECK_PATH}/study`, { study: student() });
    expect(
      await screen.findByRole('heading', { name: 'Todavía no activas esta materia' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Elegir qué estudiar' })).toHaveAttribute(
      'href',
      DECK_PATH,
    );
  });

  it('Escape also closes the welcome, and that is remembered too', async () => {
    const study = localStudyRepository(null);
    await study.setDeckActivations([{ deckId: WEEK_ID, active: true }]);
    renderApp(`${DECK_PATH}/study`, { study });
    await screen.findByRole('dialog', { name: 'Cómo se estudia aquí' });
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await waitFor(async () => expect((await study.preferences())?.welcomeSeen).toBe(true));
  });

  it('the welcome shows once: closing it is remembered', async () => {
    const study = localStudyRepository(null);
    await study.setDeckActivations([{ deckId: WEEK_ID, active: true }]);
    const first = renderApp(`${DECK_PATH}/study`, { study });
    const dialog = await screen.findByRole('dialog', { name: 'Cómo se estudia aquí' });
    expect(within(dialog).getByText(/Intenta acordarte/)).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Entendido' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await waitFor(async () => expect((await study.preferences())?.welcomeSeen).toBe(true));
    first.unmount();
    renderApp(`${DECK_PATH}/study`, { study });
    await cardText(/Frente de la tarjeta/);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('the deck page says the new cards and reviews in minutes, with its breakdown on opening it, and no preset', async () => {
    renderApp(ASSESSMENT_PATH, { study: await withWeekOn() });
    const panel = await screen.findByRole('region', { name: 'Estudiar' });
    const load = (
      await within(panel).findAllByRole('button', { name: /^\d+ nuevas · ~\d+ min/ })
    )[0]!;
    const today = within(panel).getAllByRole('group', { name: 'Para hoy' })[0]!;
    expect(load).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(load);
    expect(load).toHaveAttribute('aria-expanded', 'true');
    expect(within(today).getByText('Nuevas')).toBeInTheDocument();
    expect(screen.queryByRole('combobox', { name: 'Opciones de este mazo' })).toBeNull();
    const menu = screen.getByRole('navigation', { name: 'Menú del sitio' });
    expect(within(menu).getByRole('link', { name: 'Anki' })).toBeInTheDocument();
    expect(within(menu).queryByRole('link', { name: 'Todo el certamen' })).toBeNull();
    expect(within(menu).queryByRole('link', { name: 'S1 - Semana de prueba' })).toBeNull();
  });

  it('a week is turned on from the assessment’s page: the counts follow, and it is saved', async () => {
    const study = student();
    renderApp('/semesters/1/courses/anatomia-1/anki/certamen-1', { study });
    const toggle = await screen.findByRole('switch', { name: 'Activar S1 - Semana de prueba' });
    expect(toggle).not.toBeChecked();
    await userEvent.click(toggle);
    await waitFor(() => expect(toggle).toBeChecked());
    await waitFor(async () =>
      expect(await study.deckActivations()).toEqual([
        { deckId: WEEK_ID, active: true },
        { deckId: '20', active: true },
      ]),
    );
    expect(
      await within(screen.getByRole('group', { name: 'Para hoy' })).findByRole('button', {
        name: /nuevas/,
      }),
    ).toBeInTheDocument();
  });

  it('the page of an assessment has its new cards a day and the priorities studied', async () => {
    const study = await withWeekOn();
    renderApp('/semesters/1/courses/anatomia-1/anki/certamen-1', { study });
    const options = await screen.findByRole('region', { name: 'Opciones de Certamen 1' });
    const number = within(options).getByRole('spinbutton', { name: 'Tarjetas nuevas por día' });
    await waitFor(() => expect(number).toHaveValue(20));
    await userEvent.clear(number);
    await userEvent.type(number, '35{Enter}');
    await waitFor(async () =>
      expect((await study.assessmentSettings())[0]).toMatchObject({ newPerDay: 35 }),
    );
    const p1 = within(options).getByRole('switch', { name: 'Prioridad 1' });
    const p3 = within(options).getByRole('switch', { name: 'Prioridad 3' });
    // The test content has no cards of priority 2: it is not offered, and 1 is the only one on.
    expect(within(options).queryByRole('switch', { name: 'Prioridad 2' })).toBeNull();
    expect(p1).toBeChecked();
    expect(p1).toBeDisabled();
    expect(p3).not.toBeChecked();
    await userEvent.click(p3);
    await waitFor(async () =>
      expect((await study.assessmentSettings())[0]).toMatchObject({
        priorities: [1, 2, 3],
        newPerDay: 35,
      }),
    );
    await userEvent.click(p1);
    await waitFor(async () =>
      expect((await study.assessmentSettings())[0]).toMatchObject({ priorities: [2, 3] }),
    );
    // The last one on stays on: studying nothing is not a choice.
    expect(p3).toBeDisabled();
  });

  it('a choice of priorities that cannot be saved goes back, and the page says so', async () => {
    const study = await withWeekOn();
    study.saveAssessmentSetting = () => Promise.reject(new Error('sin red'));
    renderApp(ASSESSMENT_PATH, { study });
    const options = await screen.findByRole('region', { name: 'Opciones de Certamen 1' });
    const p3 = within(options).getByRole('switch', { name: 'Prioridad 3' });
    await waitFor(() => expect(p3).toBeEnabled());
    await userEvent.click(p3);
    expect(await within(options).findByRole('alert')).toHaveTextContent('No se pudo guardar');
    expect(p3).not.toBeChecked();
  });

  it('content without priorities 2 or 3 (or from before them) does not offer to choose', async () => {
    for (const priorityCards of [[4, 0, 0] as [number, number, number], undefined]) {
      const catalog = structuredClone(CATALOG);
      catalog.anki.decks = catalog.anki.decks.map(({ priorityCards: _p, ...d }) =>
        priorityCards ? { ...d, priorityCards } : d,
      );
      const page = renderApp(ASSESSMENT_PATH, {
        study: student(),
        api: fakeApi({ catalog: async () => catalog }),
      });
      const options = await screen.findByRole('region', { name: 'Opciones de Certamen 1' });
      expect(
        within(options).getByRole('spinbutton', { name: 'Tarjetas nuevas por día' }),
      ).toBeInTheDocument();
      expect(within(options).queryByRole('switch', { name: 'Prioridad 1' })).toBeNull();
      page.unmount();
    }
  });

  it('content with only priority 3 comes without choosing, also after saving the number, and saves no choice', async () => {
    const catalog = structuredClone(CATALOG);
    catalog.anki.decks = catalog.anki.decks.map((d) =>
      d.priorityCards
        ? { ...d, priorityCards: [0, 0, d.priorityCards.reduce((t, n) => t + n, 0)] }
        : d,
    );
    const base = fakeApi({ catalog: async () => catalog });
    const api = fakeApi({
      catalog: async () => catalog,
      deck: async (id) => {
        const d = await base.deck(id);
        return { ...d, cards: d.cards.map((c) => ({ ...c, priority: 3 })) };
      },
    });
    const study = await withWeekOn();
    const page = renderApp(ASSESSMENT_PATH, { study, api });
    const options = await screen.findByRole('region', { name: 'Opciones de Certamen 1' });
    const number = within(options).getByRole('spinbutton', { name: 'Tarjetas nuevas por día' });
    await waitFor(() => expect(number).toHaveValue(20));
    expect(within(options).queryByRole('switch')).toBeNull();
    await userEvent.clear(number);
    await userEvent.type(number, '35{Enter}');
    await waitFor(async () =>
      expect((await study.assessmentSettings())[0]).toMatchObject({ newPerDay: 35 }),
    );
    expect((await study.assessmentSettings())[0]!.priorities).toBeUndefined();
    page.unmount();
    renderApp(`${DECK_PATH}/study`, { study, api });
    await cardText(/Frente de la tarjeta/);
  });

  it('a student who studied priority 3 without choosing hears that it no longer comes, until choosing', async () => {
    const study = await withWeekOn();
    await study.recordReview({
      card: { noteGuid: 'cloze-1', ord: 1, deckId: '21' },
      expectedUpdatedAt: null,
      rating: 3,
      queueBefore: 'new',
      interval: 1,
      lastInterval: 0,
      durationMs: 3000,
      state: {
        phase: 'review',
        interday: true,
        remainingSteps: 0,
        due: new Date(Date.now() + 86_400_000).toISOString(),
        interval: 1,
        stability: 2,
        difficulty: 5,
        reps: 1,
        lapses: 0,
        lastReview: new Date().toISOString(),
        suspended: false,
        leech: false,
      },
      bury: [],
      buriedUntil: null,
    });
    await study.setCardPriorities([{ noteGuid: 'cloze-1', ord: 1, priority: 3 }]);
    renderApp(ASSESSMENT_PATH, { study });
    const options = await screen.findByRole('region', { name: 'Opciones de Certamen 1' });
    expect(await within(options).findByRole('status')).toHaveTextContent(
      /Ya estudiaste tarjetas de la prioridad 3/,
    );
    const p3 = within(options).getByRole('switch', { name: 'Prioridad 3' });
    await waitFor(() => expect(p3).toBeEnabled());
    await userEvent.click(p3);
    // The word gives its place back to the help (its text stays, hidden, keeping the room).
    await waitFor(() => expect(within(options).queryByRole('status')).toBeNull());
    expect(
      within(options).getByText(/^Las nuevas salen de las prioridades/, { selector: 'p' }),
    ).toBeVisible();
  });

  it('«Quien ya estudió no pierde nada»: what they answered counts as on, until they turn it off', async () => {
    const study = student();
    await study.recordReview({
      card: { noteGuid: 's@/AqX%n?#', ord: 0, deckId: '20' },
      expectedUpdatedAt: null,
      rating: 3,
      queueBefore: 'new',
      interval: -600,
      lastInterval: 0,
      durationMs: 3000,
      state: {
        phase: 'learning',
        interday: false,
        remainingSteps: 1,
        due: new Date(Date.now() + 600_000).toISOString(),
        interval: 0,
        stability: 2,
        difficulty: 5,
        reps: 1,
        lapses: 0,
        lastReview: new Date().toISOString(),
        suspended: false,
        leech: false,
      },
      bury: [],
      buriedUntil: null,
    });
    renderApp(DECK_PATH, { study });
    const toggle = await screen.findByRole('switch', { name: 'Activar S1 - Semana de prueba' });
    expect(toggle).toBeChecked();
    await userEvent.click(toggle);
    await waitFor(async () =>
      expect(await study.deckActivations()).toEqual([
        { deckId: WEEK_ID, active: false },
        { deckId: '20', active: false },
      ]),
    );
    await waitFor(() => expect(toggle).not.toBeChecked());
  });
});

describe('the study screen in simple mode', () => {
  async function studying(study: StudyRepository) {
    renderApp(`${DECK_PATH}/study`, { study });
    await cardText(/Frente de la tarjeta/);
    return study;
  }
  const answers = () => within(screen.getByRole('group', { name: 'Responder' }));

  it('two buttons: 1 is «Otra vez» and 2, space or Enter is «Bien» (the rating of FSRS is 3)', async () => {
    const study = await studying(await withWeekOn());
    const first = await cardText(/Frente de la tarjeta/);
    fireEvent.keyDown(window, { key: ' ' });
    await cardText(/Reverso de la tarjeta/);
    expect(
      answers()
        .getAllByRole('button')
        .map((b) => b.getAttribute('aria-label')),
    ).toEqual(['Otra vez (<1 m)', 'Bien (<10 m)']);
    fireEvent.keyDown(window, { key: '3' });
    fireEvent.keyDown(window, { key: '4' });
    expect(await study.answersSince(new Date(0))).toHaveLength(0);
    expect(screen.getByRole('region', { name: /Reverso de la tarjeta/ })).toBeInTheDocument();
    fireEvent.keyDown(window, { key: '2' });
    await waitFor(async () =>
      expect(await study.ratedSince(new Date(0))).toEqual([expect.objectContaining({ rating: 3 })]),
    );
    expect(await cardText(/Frente de la tarjeta/)).not.toBe(first);
    fireEvent.keyDown(window, { key: ' ' });
    await cardText(/Reverso de la tarjeta/);
    fireEvent.keyDown(window, { key: '1' });
    await waitFor(async () =>
      expect((await study.ratedSince(new Date(0))).map((a) => a.rating)).toEqual([3, 1]),
    );
  });

  it('without «Mostrar el temporizador», there is no time on the card', async () => {
    await studying(await withWeekOn());
    expect(screen.queryByRole('timer')).toBeNull();
  });

  it('with «Mostrar el temporizador», the time stays on the card with the answer', async () => {
    await studying(await withWeekOn(student({ showAnswerTimer: true })));
    expect(screen.getByRole('timer', { name: 'Tiempo en esta tarjeta' })).toHaveTextContent('0:00');
    fireEvent.keyDown(window, { key: ' ' });
    await cardText(/Reverso de la tarjeta/);
    expect(screen.getByRole('timer', { name: 'Tiempo en esta tarjeta' })).toBeInTheDocument();
  });

  it('with the optional auto-reveal timer, shows a countdown on the front and hides it on the answer', async () => {
    await studying(await withWeekOn());
    await userEvent.click(screen.getByRole('button', { name: 'Temporizador automático' }));
    await userEvent.click(screen.getByRole('button', { name: '10 s' }));
    expect(screen.getByRole('timer', { name: /Respuesta automática en/ })).toBeInTheDocument();
    fireEvent.keyDown(window, { key: ' ' });
    await cardText(/Reverso de la tarjeta/);
    expect(screen.queryByRole('timer', { name: /Respuesta automática en/ })).toBeNull();
    localStorage.removeItem('qv:auto-reveal-seconds');
  });

  it('«Mostrar los 4 botones» brings them back without the full mode', async () => {
    await studying(await withWeekOn(student({ fourButtons: true })));
    fireEvent.keyDown(window, { key: ' ' });
    await cardText(/Reverso de la tarjeta/);
    expect(answers().getAllByRole('button')).toHaveLength(4);
  });

  it('«Saltar por hoy» buries only that card, «No mostrar más» suspends the card, and undo is a button', async () => {
    const study = await studying(await withWeekOn());
    const rows = async () =>
      (await study.allCards()).map((c) => [c.noteGuid, c.ord, c.buriedUntil !== null]);
    const skipFromMenu = async () => {
      await userEvent.click(screen.getByRole('button', { name: 'Más' }));
      await userEvent.click(await screen.findByRole('menuitem', { name: /Saltar por hoy/ }));
    };
    const skipFromKeyboard = () =>
      act(async () => {
        fireEvent.keyDown(window, { key: '-' });
        await Promise.resolve();
      });
    await userEvent.click(screen.getByRole('button', { name: 'Más' }));
    let menu = await screen.findByRole('menu');
    expect(within(menu).queryByRole('menuitem', { name: /Enterrar/ })).toBeNull();
    expect(within(menu).queryByRole('menuitem', { name: /Suspender/ })).toBeNull();
    await userEvent.keyboard('{Escape}');
    await skipFromKeyboard();
    expect(await screen.findByText('Saltada por hoy.')).toBeInTheDocument();
    await cardText(/Frente de la tarjeta/);
    // The second is the cloze's first hole: its second, in another deck, is not buried with it, from the menu or
    // from the keyboard.
    const skipped = [
      ['s@/AqX%n?#', 0, true],
      ['cloze-1', 0, true],
    ];
    await skipFromMenu();
    await waitFor(async () => expect(await rows()).toEqual(skipped));
    await userEvent.click(screen.getByRole('button', { name: 'Deshacer' }));
    expect(await screen.findByText('Deshecho: Saltar por hoy')).toBeInTheDocument();
    await waitFor(async () => expect(await study.allCards()).toHaveLength(1));
    await cardText(/Frente de la tarjeta/);
    await skipFromKeyboard();
    await waitFor(async () => expect(await rows()).toEqual(skipped));
    await userEvent.click(screen.getByRole('button', { name: 'Deshacer' }));
    await waitFor(async () => expect(await study.allCards()).toHaveLength(1));
    await userEvent.click(screen.getByRole('button', { name: 'Deshacer' }));
    await waitFor(async () => expect(await study.allCards()).toEqual([]));

    await userEvent.click(screen.getByRole('button', { name: 'Más' }));
    menu = await screen.findByRole('menu');
    await userEvent.click(within(menu).getByRole('menuitem', { name: /No mostrar más/ }));
    await waitFor(async () =>
      expect(await study.allCards()).toEqual([expect.objectContaining({ suspended: true })]),
    );
  });

  it('«Saltar por hoy» on the last card ends the day, and «Deshacer» brings that card back', async () => {
    const study = await studying(await withWeekOn());
    const buried = async () => (await study.allCards()).filter((c) => c.buriedUntil !== null);
    const ended = () => screen.queryByRole('heading', { name: 'Listo por hoy' });
    let skipped = 0;
    while (!ended()) {
      expect(skipped).toBeLessThan(30);
      await cardText(/Frente de la tarjeta/);
      await act(async () => {
        fireEvent.keyDown(window, { key: '-' });
        await Promise.resolve();
      });
      skipped++;
      await waitFor(async () => expect(await buried()).toHaveLength(skipped));
      await waitFor(() =>
        expect(
          ended() ?? screen.queryByRole('region', { name: /Frente de la tarjeta/ }),
        ).not.toBeNull(),
      );
    }
    expect(skipped).toBeGreaterThan(1);
    expect(screen.getByText('Las tarjetas que saltaste vuelven mañana.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Deshacer' }));
    expect(await screen.findByText('Deshecho: Saltar por hoy')).toBeInTheDocument();
    await cardText(/Frente de la tarjeta/);
    expect(ended()).toBeNull();
    await waitFor(async () => expect(await buried()).toHaveLength(skipped - 1));
  });

  it('one flag, «Marcar para revisar», that goes on and off', async () => {
    const study = await studying(await withWeekOn());
    await userEvent.click(screen.getByRole('button', { name: 'Más' }));
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Marcar para revisar' }));
    expect(await screen.findByLabelText('Marcada para revisar')).toBeInTheDocument();
    await waitFor(async () => expect((await study.allCards())[0]?.flag).toBe(1));
    await userEvent.click(screen.getByRole('button', { name: 'Más' }));
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Quitar la marca' }));
    await waitFor(async () => expect((await study.allCards())[0]?.flag).toBe(0));
  });

  it('with a big load, it warns once and offers to stop', async () => {
    const study = await withWeekOn();
    study.medianAnswerMs = async () => 500_000;
    await studying(study);
    const notice = (await screen.findAllByRole('status')).find((s) =>
      /Hoy son \d+ tarjetas/.test(s.textContent),
    )!;
    expect(notice).toBeDefined();
    expect(within(notice).getByRole('link', { name: 'Parar por hoy' })).toHaveAttribute(
      'href',
      DECK_PATH,
    );
    await userEvent.click(within(notice).getByRole('button', { name: 'Seguir' }));
    expect(screen.queryByText(/Hoy son \d+ tarjetas/)).toBeNull();
  });

  it('finished, it says what is next', async () => {
    const study = await withWeekOn();
    renderApp(`${DECK_PATH}/study`, { study });
    await cardText(/Frente de la tarjeta/);
    for (let i = 0; i < 10 && !screen.queryByRole('heading', { name: 'Listo por hoy' }); i++) {
      await act(async () => {
        fireEvent.keyDown(window, { key: '-' });
        await Promise.resolve();
      });
    }
    expect(await screen.findByRole('heading', { name: 'Listo por hoy' })).toBeInTheDocument();
    expect(screen.getByText('Las tarjetas que saltaste vuelven mañana.')).toBeInTheDocument();
    expect(screen.queryByText(/Felicitaciones/)).toBeNull();
  });
});

const slowDeck = () => fakeApi({ deck: () => new Promise(() => {}) });

describe('while the data arrives, nothing that will have to change', () => {
  it('the deck page does not show the table of the full Anki', async () => {
    renderApp(ASSESSMENT_PATH, { study: student(), api: slowDeck() });
    const list = await screen.findByRole('list', { name: 'Submazos' });
    expect(within(list).getByText('S1 - Semana de prueba')).toBeInTheDocument();
    expect(screen.queryByRole('table', { name: 'Submazos' })).toBeNull();
    expect(await screen.findByRole('switch', { name: /Activar S1/ })).not.toBeChecked();
  });

  it('nor while the preferences load: the switches wait, with their room', async () => {
    const study = student();
    study.preferences = () => new Promise(() => {});
    renderApp(ASSESSMENT_PATH, { study, api: slowDeck() });
    await screen.findByRole('list', { name: 'Submazos' });
    expect(screen.queryByRole('table', { name: 'Submazos' })).toBeNull();
    // The week switches depend on the preferences. The priorities do not (they are the assessment's setting): theirs
    // show that the plan has arrived, all the week ones would need if they did not wait.
    expect(await screen.findByRole('switch', { name: 'Prioridad 3' })).toBeInTheDocument();
    expect(screen.queryByRole('switch', { name: /Activar/ })).toBeNull();
  });

  it('in «Modo avanzado», the same list and a button for the configuration of each deck', async () => {
    renderApp(ASSESSMENT_PATH, { study: fullAnkiStudy(), api: slowDeck() });
    expect(await screen.findByRole('switch', { name: /Activar S1/ })).toBeInTheDocument();
    expect(screen.queryByRole('table', { name: 'Submazos' })).toBeNull();
    await userEvent.click(
      await screen.findByRole('button', { name: 'Configuración de S1 - Semana de prueba' }),
    );
    const dialog = await screen.findByRole('dialog');
    expect(
      await within(dialog).findByRole('button', { name: /^Configuración de este mazo:/ }),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByRole('link', { name: 'Editar o crear configuraciones' }),
    ).toHaveAttribute('href', expect.stringContaining('/settings/deck-options'));
  });

  it('the course’s page has what to turn on before the counts arrive', async () => {
    renderApp(COURSE_PATH, { study: student(), api: slowDeck() });
    const units = await screen.findByRole('button', { name: /Qué estás estudiando · 0 de 1/ });
    expect(units).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('switch', { name: /Activar S1/ })).toBeNull();
    await userEvent.click(units);
    expect(await screen.findByRole('switch', { name: /Activar S1/ })).toBeInTheDocument();
  });

  it('the home page does not offer «Estudiar» until it knows there is something to study', async () => {
    const study = await withWeekOn();
    study.homeCounts = () => new Promise(() => {});
    renderApp('/home', { study, api: slowDeck() });
    const today = await screen.findByRole('region', { name: 'Hoy' });
    expect(within(today).getByRole('link', { name: /Anatomía I/ })).toBeInTheDocument();
    expect(within(today).queryByRole('link', { name: /Estudiar/ })).toBeNull();
    expect(within(today).queryByRole('link', { name: 'Elegir qué estudiar' })).toBeNull();
  });

  it('the home page counts without the deck', async () => {
    let decks = 0;
    const api = fakeApi({
      deck: () => {
        decks++;
        return new Promise(() => {});
      },
    });
    renderApp('/home', { study: await withWeekOn(), api });
    const today = await screen.findByRole('region', { name: 'Hoy' });
    expect(await within(today).findByRole('link', { name: /Estudiar/ })).toBeInTheDocument();
    expect(within(today).getByRole('button', { name: /para hoy · ~\d+ min/ })).toBeInTheDocument();
    expect(decks).toBe(0);
  });

  it('with nothing on, «Hoy» says so and offers to choose, and the first steps show', async () => {
    renderApp('/home', { study: student() });
    const today = await screen.findByRole('region', { name: 'Hoy' });
    expect(
      within(today).getByText(/Todavía no activas nada de lo que estás viendo/),
    ).toBeInTheDocument();
    expect(within(today).getByRole('link', { name: 'Elegir qué estudiar' })).toBeInTheDocument();
    const steps = screen.getByRole('region', { name: 'Primeros pasos' });
    expect(within(steps).getByText('Elige tus ramos')).toBeInTheDocument();
    expect(within(steps).getAllByText(/\(pendiente\)/, { selector: 'span' })).toHaveLength(3);
  });
});

describe('when the data does not arrive', () => {
  const failing = () => fakeApi({ deck: () => Promise.reject(new Error('sin conexión')) });

  it('the course’s page says so instead of a skeleton forever', async () => {
    renderApp(COURSE_PATH, { study: student(), api: failing() });
    expect(await screen.findByText('No se pudo cargar.')).toBeInTheDocument();
  });

  it('the home page too', async () => {
    const study = await withWeekOn();
    study.homeCounts = () => Promise.reject(new Error('sin conexión'));
    renderApp('/home', { study, api: failing() });
    const today = await screen.findByRole('region', { name: 'Hoy' });
    expect(await within(today).findByRole('button', { name: 'Reintentar' })).toBeInTheDocument();
  });

  it('without the plan, the deck page offers to try again', async () => {
    const study = student();
    study.deckActivations = () => Promise.reject(new Error('No se pudo leer'));
    renderApp(DECK_PATH, { study });
    expect(await screen.findByRole('button', { name: 'Reintentar' })).toBeInTheDocument();
  });
});

describe('two changes in a row', () => {
  it('saving the first one does not undo the second on the screen', async () => {
    const study = await withWeekOn();
    const save = study.setDeckActivations.bind(study);
    let release = () => {};
    study.setDeckActivations = (rows) =>
      new Promise<void>((resolve) => {
        release = resolve;
      }).then(() => save(rows));
    const saveSetting = study.assessmentSettings.bind(study);
    let reads = 0;
    study.assessmentSettings = () => {
      reads++;
      return saveSetting();
    };
    const keep = study.saveAssessmentSetting.bind(study);
    let releaseSecond = () => {};
    study.saveAssessmentSetting = (setting) =>
      new Promise<void>((resolve) => {
        releaseSecond = resolve;
      }).then(() => keep(setting));

    const client = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: WRITE_DEFAULTS },
    });
    const saving = () => client.isMutating({ mutationKey: ['study', 'plan-change'] });
    renderApp(ASSESSMENT_PATH, { study, queryClient: client });
    const week = await screen.findByRole('switch', { name: /Activar S1/ });
    const extras = await screen.findByRole('switch', { name: 'Prioridad 3' });
    await waitFor(() => expect(week).toBeChecked());
    await userEvent.click(week);
    await userEvent.click(extras);
    expect(week).not.toBeChecked();
    expect(extras).toBeChecked();
    const before = reads;
    act(() => release());
    // The first save has ended, with whatever its end starts.
    await waitFor(() => expect(saving()).toBe(1));
    expect(reads).toBe(before);
    expect(extras).toBeChecked();
    act(() => releaseSecond());
    await waitFor(() => expect(saving()).toBe(0));
    expect(reads).toBeGreaterThan(before);
    expect(week).not.toBeChecked();
    expect(extras).toBeChecked();
    expect(await study.assessmentSettings()).toEqual([
      { deckId: '4', newPerDay: null, priorities: [1, 2, 3] },
    ]);
  });

  it('a change that fails goes back, and says so', async () => {
    const study = student();
    study.setDeckActivations = () => Promise.reject(new Error('sin conexión'));
    renderApp(DECK_PATH, { study });
    const toggle = await screen.findByRole('switch', { name: /Activar S1/ });
    await userEvent.click(toggle);
    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo guardar');
    await waitFor(() => expect(toggle).not.toBeChecked());
  });
});

describe('a page with nothing to show still says what to do', () => {
  const EXTRAS_PATH = `${DECK_PATH}/extras`;

  it('a lecture or an Extras has no page of its own: there is nothing more inside them', async () => {
    for (const path of [DECK_PATH, EXTRAS_PATH]) {
      const page = renderApp(path, { study: await withWeekOn() });
      expect(
        await screen.findByRole('region', { name: 'Opciones de Certamen 1' }),
      ).toBeInTheDocument();
      page.unmount();
    }
  });

  it('studying it, the same: not «turn the lecture on», which is on, but the priority not chosen', async () => {
    renderApp(`${EXTRAS_PATH}/study`, { study: await withWeekOn() });
    expect(await screen.findByRole('heading', { name: 'Listo por hoy' })).toBeInTheDocument();
    expect(
      screen.getByText(/Queda 1 tarjeta nueva de prioridades que no elegiste/),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Todavía no activas/)).toBeNull();
    expect(screen.getByRole('link', { name: 'Certamen 1' })).toHaveAttribute(
      'href',
      ASSESSMENT_PATH,
    );
  });

  it('a course without material does not exist, nor its Anki page', async () => {
    const page = renderApp('/semesters/2/courses/fisica', { study: student() });
    expect(
      await screen.findByRole('heading', { name: 'Esta página no aparece ni en el Netter' }),
    ).toBeInTheDocument();
    page.unmount();
    renderApp('/semesters/2/courses/fisica/anki', { study: student() });
    expect((await screen.findAllByRole('link', { name: /Inicio/ })).length).toBeGreaterThan(0);
    expect(screen.queryByRole('heading', { name: /Todavía no activas/ })).toBeNull();
  });

  it('the pages only of the full mode, by URL, take to «Anki general»', async () => {
    for (const url of [
      '/settings/deck-options?preset=Default',
      '/settings/anki?deck=20',
      `${DECK_PATH.replace('/certamen-1/s1-semana-de-prueba/mazo-de-prueba', '/mazo-de-prueba')}/options`,
    ]) {
      const page = renderApp(url, { study: student() });
      expect(await screen.findByRole('heading', { name: 'Anki general' })).toBeInTheDocument();
      expect(screen.queryByRole('heading', { name: 'Configuración de mazos' })).toBeNull();
      page.unmount();
    }
  });

  it('with nothing left in what is on, «Listo por hoy» and more to turn on when there is', async () => {
    const study = await withWeekOn();
    await study.saveAssessmentSetting({ deckId: '4', newPerDay: 0 });
    renderApp(`${DECK_PATH}/study`, { study });
    expect(await screen.findByRole('heading', { name: 'Listo por hoy' })).toBeInTheDocument();
    expect(screen.getByText(/subir el número/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Volver al mazo' })).toHaveAttribute('href', DECK_PATH);
  });
});

describe('the keyboard in the study screen', () => {
  function withMaterial(): Catalog {
    const copy = structuredClone(CATALOG);
    const assessment = copy.semesters[0]!.courses[0]!.assessments[0]!;
    assessment.notes = [
      {
        ...copy.semesters[1]!.courses[0]!.assessments[0]!.notes[0]!,
        id: 'AP-A1-S1-01',
        slug: 'mazo-de-prueba',
        courseId: 'anatomia-1',
        assessmentId: assessment.id,
        practice: { deck: 'Mazo de prueba' },
      },
    ];
    return copy;
  }

  it('a card whose article has a test links to its questions too, once the answer shows', async () => {
    const catalog = withMaterial();
    const assessment = catalog.semesters[0]!.courses[0]!.assessments[0]!;
    assessment.notes[0]!.practice = {
      deck: 'Mazo de prueba',
      quizId: 'practica',
      section: 'pautas',
    };
    assessment.quizzes = [
      {
        ...catalog.semesters[1]!.courses[0]!.assessments[0]!.quizzes[0]!,
        id: 'practica',
        slug: 'practica',
        courseId: 'anatomia-1',
        assessmentId: assessment.id,
      },
    ];
    renderApp(`${DECK_PATH}/study`, {
      study: await withWeekOn(),
      api: fakeApi({ catalog: async () => catalog }),
    });
    await cardText(/Frente de la tarjeta/);
    await userEvent.click(screen.getByRole('button', { name: 'Más' }));
    const early = await screen.findByRole('menuitem', { name: 'Preguntas' });
    expect(early).toHaveAttribute('aria-disabled', 'true');
    expect(early).not.toHaveAttribute('href');
    await userEvent.keyboard('{Escape}');
    fireEvent.keyDown(window, { key: ' ' });
    await cardText(/Reverso de la tarjeta/);
    await userEvent.click(screen.getByRole('button', { name: 'Más' }));
    expect(await screen.findByRole('menuitem', { name: 'Preguntas' })).toHaveAttribute(
      'href',
      '/semesters/1/courses/anatomia-1/tests/certamen-1/practica/pautas',
    );
    expect(screen.getByRole('menuitem', { name: 'Ver apunte' })).toHaveAttribute(
      'target',
      '_blank',
    );
  });

  it('no link under the answers: the material is only in «Más»', async () => {
    renderApp(`${DECK_PATH}/study`, {
      study: await withWeekOn(),
      api: fakeApi({ catalog: async () => withMaterial() }),
    });
    await cardText(/Frente de la tarjeta/);
    fireEvent.keyDown(window, { key: ' ' });
    await cardText(/Reverso de la tarjeta/);
    expect(screen.queryByRole('link', { name: 'Ver apunte' })).toBeNull();
  });

  it('after opening «Ver apunte», Enter answers: it does not open the article again', async () => {
    const study = await withWeekOn();
    renderApp(`${DECK_PATH}/study`, {
      study,
      api: fakeApi({ catalog: async () => withMaterial() }),
    });
    await cardText(/Frente de la tarjeta/);
    fireEvent.keyDown(window, { key: ' ' });
    await cardText(/Reverso de la tarjeta/);
    await userEvent.click(screen.getByRole('button', { name: 'Más' }));
    const link = await screen.findByRole('menuitem', { name: 'Ver apunte' });
    expect(link).toHaveAttribute('target', '_blank');
    fireEvent.click(link);
    await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
    expect(document.activeElement).not.toBe(screen.getByRole('button', { name: 'Más' }));
    fireEvent.keyDown(document.body, { key: 'Enter' });
    await waitFor(async () =>
      expect(await study.ratedSince(new Date(0))).toEqual([expect.objectContaining({ rating: 3 })]),
    );
  });

  it.each([
    ['simple', withWeekOn],
    ['full', async () => fullAnkiStudy()],
  ])(
    'a tip once in the %s mode: after answering, a dot on «Más» says that «Ver apunte» is in it, until it opens',
    async (_mode, student) => {
      window.localStorage.removeItem('qv-tips-shown');
      window.sessionStorage.clear();
      const study = await student();
      const { container } = renderApp(`${DECK_PATH}/study`, {
        study,
        api: fakeApi({ catalog: async () => withMaterial() }),
      });
      const tip = 'Aquí está «Ver apunte»: lleva al apunte del que sale esta tarjeta.';
      const more = () => screen.getByRole('button', { name: 'Más' });
      await cardText(/Frente de la tarjeta/);
      fireEvent.keyDown(window, { key: ' ' });
      await cardText(/Reverso de la tarjeta/);
      expect(more()).not.toHaveAccessibleDescription();
      fireEvent.keyDown(document.body, { key: 'Enter' });
      await cardText(/Frente de la tarjeta/);
      fireEvent.keyDown(window, { key: ' ' });
      await waitFor(() => expect(more()).toHaveAccessibleDescription(tip));
      expect(more()).toHaveAttribute('title', tip);
      expect(container.querySelectorAll('[data-hint]')).toHaveLength(1);
      await userEvent.click(more());
      expect(await screen.findByRole('menuitem', { name: 'Ver apunte' })).toBeInTheDocument();
      expect(more()).not.toHaveAccessibleDescription();
      expect(container.querySelector('[data-hint]')).toBeNull();
      await waitFor(async () =>
        expect((await study.preferences())?.dismissed).toContain('tip-material'),
      );
    },
  );

  it('with the welcome open, the keys do nothing behind it; closed, they work', async () => {
    const study = localStudyRepository(null);
    await study.setDeckActivations([{ deckId: WEEK_ID, active: true }]);
    renderApp(`${DECK_PATH}/study`, { study });
    const dialog = await screen.findByRole('dialog', { name: 'Cómo se estudia aquí' });
    const close = within(dialog).getByRole('button', { name: 'Entendido' });
    for (const key of [' ', 'Enter', '1', '2', '-', '@']) fireEvent.keyDown(close, { key });
    expect(await study.allCards()).toEqual([]);
    expect(screen.queryByRole('region', { name: /Reverso de la tarjeta/ })).toBeNull();
    await userEvent.click(close);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    fireEvent.keyDown(document.body, { key: ' ' });
    await cardText(/Reverso de la tarjeta/);
  });

  it('writing a report does not skip, hide or answer', async () => {
    const study = await withWeekOn();
    renderApp(`${DECK_PATH}/study`, { study });
    await cardText(/Frente de la tarjeta/);
    fireEvent.keyDown(window, { key: ' ' });
    await cardText(/Reverso de la tarjeta/);
    await userEvent.click(screen.getByRole('button', { name: 'Más' }));
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Reportar error' }));
    const box = await screen.findByLabelText('¿Qué está mal?');
    await userEvent.type(box, '1-2 @ error');
    expect(box).toHaveValue('1-2 @ error');
    expect(await study.allCards()).toEqual([]);
    expect(await study.ratedSince(new Date(0))).toEqual([]);
  });

  it('with the menu open, the keys of the card do nothing', async () => {
    const study = await withWeekOn();
    renderApp(`${DECK_PATH}/study`, { study });
    await cardText(/Frente de la tarjeta/);
    fireEvent.keyDown(window, { key: ' ' });
    await cardText(/Reverso de la tarjeta/);
    await userEvent.click(screen.getByRole('button', { name: 'Más' }));
    const menu = await screen.findByRole('menu');
    for (const key of ['1', '2', '-', '@']) fireEvent.keyDown(menu, { key });
    expect(await study.ratedSince(new Date(0))).toEqual([]);
    expect(await study.allCards()).toEqual([]);
  });

  it('with the 4 buttons, the four keys, and space is still «Bien»', async () => {
    const study = await withWeekOn(student({ fourButtons: true }));
    renderApp(`${DECK_PATH}/study`, { study });
    for (const key of ['4', ' ']) {
      await cardText(/Frente de la tarjeta/);
      fireEvent.keyDown(window, { key: ' ' });
      await cardText(/Reverso de la tarjeta/);
      fireEvent.keyDown(window, { key });
    }
    await waitFor(async () =>
      expect((await study.ratedSince(new Date(0))).map((a) => a.rating)).toEqual([4, 3]),
    );
  });

  it('before showing the answer, 1 and 2 do not answer', async () => {
    const study = await withWeekOn();
    renderApp(`${DECK_PATH}/study`, { study });
    await cardText(/Frente de la tarjeta/);
    fireEvent.keyDown(window, { key: '1' });
    fireEvent.keyDown(window, { key: '2' });
    expect(await study.ratedSince(new Date(0))).toEqual([]);
    expect(screen.getByRole('button', { name: 'Mostrar respuesta' })).toBeInTheDocument();
  });

  it('a key held down answers only once', async () => {
    const study = await withWeekOn();
    renderApp(`${DECK_PATH}/study`, { study });
    await cardText(/Frente de la tarjeta/);
    fireEvent.keyDown(window, { key: ' ' });
    await cardText(/Reverso de la tarjeta/);
    fireEvent.keyDown(window, { key: '2' });
    fireEvent.keyDown(window, { key: '2', repeat: true });
    fireEvent.keyDown(window, { key: ' ', repeat: true });
    await cardText(/Frente de la tarjeta/);
    await waitFor(async () => expect(await study.ratedSince(new Date(0))).toHaveLength(1));
    expect(screen.queryByRole('region', { name: /Reverso de la tarjeta/ })).toBeNull();
  });
});

describe('«Opciones» in simple mode', () => {
  it('«Anki general»: the advanced mode apart, then the 4 buttons and the hour; nothing of the presets', async () => {
    const study = student();
    renderApp('/settings/anki', { study });
    expect(await screen.findByRole('heading', { name: 'Anki general' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Modo avanzado' })).toBeInTheDocument();
    const general = screen.getByRole('region', { name: 'General' });
    expect(within(general).getByRole('switch', { name: 'Mostrar los 4 botones' })).toBeEnabled();
    expect(within(general).getByLabelText('Tu día de estudio termina a las')).toBeVisible();
    expect(screen.queryByRole('region', { name: 'Avanzado' })).toBeNull();
    expect(screen.queryByLabelText('Límite del estudio por adelantado')).toBeNull();
    expect(screen.queryByText('Configuración de mazos')).toBeNull();
    await userEvent.click(screen.getByRole('switch', { name: /Mostrar los 4 botones/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    await waitFor(async () => expect((await study.preferences())?.fourButtons).toBe(true));
  });

  it('turning on the full mode brings everything back', async () => {
    const study = student();
    renderApp('/settings/anki', { study });
    await userEvent.click(await screen.findByRole('switch', { name: /Modo avanzado/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    const extras = await screen.findByRole('region', { name: 'Avanzado' });
    expect(within(extras).getByLabelText('Límite del estudio por adelantado')).toBeInTheDocument();
    expect(screen.getByRole('switch', { name: 'Mostrar los 4 botones' })).toBeEnabled();
    expect(screen.getByRole('switch', { name: 'Mostrar los 4 botones' })).not.toBeChecked();
    expect((await screen.findAllByText('Configuración de mazos')).length).toBeGreaterThan(0);
    expect((await study.preferences())?.fullAnki).toBe(true);
  });

  it('«Configuración de mazos» goes to «Anki general» without the full mode, and stays with it', async () => {
    const simple = renderApp('/settings/deck-options', { study: student() });
    expect(await screen.findByRole('heading', { name: 'Anki general' })).toBeInTheDocument();
    simple.unmount();
    renderApp('/settings/deck-options', { study: fullAnkiStudy() });
    expect(
      await screen.findByRole('heading', { name: 'Configuración de mazos' }),
    ).toBeInTheDocument();
  });
});
