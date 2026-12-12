// The regions and sources in the gymkana's «Modo Anki»: one turned off stops its new cards (in today's counts and in
// the queue), what was already seen still comes to review, and the choice is saved with the assessment's setting.
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import type { AnkiTreeDeck, CardSummary } from '@qv/schema';
import {
  GYM_CATALOG,
  GYM_DECK,
  GYM_INDEX,
  GYM_PAGE,
  gymkanaApi,
} from '../../../test/fixtures/gymkana';
import { renderApp } from '../../../test/render';
import { answer, card, DAY, state } from '../../../test/studyContract';
import { FacetsUnavailableError, localStudyRepository } from '../../progress/api/repository';

const ASSESSMENT_DECK = '31';
const STUDY = '/semesters/2/courses/anatomia-2/anki/certamen-2/gymkana/study?from=gymkana';
const ONE = [1, 0, 0, 0, 0, 0, 0];
const NONE = [0, 0, 0, 0, 0, 0, 0];
const FACETS: NonNullable<AnkiTreeDeck['facets']> = [
  {
    region: 'cuello',
    source: 'Atlas',
    cards: [1, 0, 0],
    exclusiveNotesByMask: ONE,
    closedNotesByMask: NONE,
  },
  {
    region: 'cuello',
    source: 'Modelos',
    cards: [1, 0, 0],
    exclusiveNotesByMask: ONE,
    closedNotesByMask: NONE,
  },
  {
    region: 'orbita',
    source: 'Atlas',
    cards: [1, 0, 0],
    exclusiveNotesByMask: ONE,
    closedNotesByMask: NONE,
  },
];
const PLACE: Record<string, Pick<CardSummary, 'region' | 'source'>> = {
  'gym-1': { region: 'orbita', source: 'Atlas' },
  'gym-2': { region: 'cuello', source: 'Modelos' },
  'gym-3': { region: 'cuello', source: 'Atlas' },
};

/** The gymkana with its stations' regions and sources, as the content gives them; `places` changes its meta. */
function api(places?: Pick<NonNullable<typeof GYM_INDEX.gymkanas>[number], 'regions' | 'sources'>) {
  const catalog = structuredClone(GYM_CATALOG);
  for (const d of catalog.anki.decks) {
    if (d.id === ASSESSMENT_DECK || d.id === GYM_DECK) d.facets = FACETS;
  }
  const base = gymkanaApi();
  const index = places
    ? { ...GYM_INDEX, gymkanas: [{ ...GYM_INDEX.gymkanas![0]!, ...places }] }
    : GYM_INDEX;
  return gymkanaApi({
    catalog: async () => catalog,
    cardIndex: async () => index,
    deck: async (id) => {
      const d = await base.deck(id);
      return { ...d, cards: d.cards.map((c) => ({ ...c, ...PLACE[c.noteGuid] })) };
    },
  });
}

/** A student with the gymkana on and one station of the neck already studied, due today. */
async function student() {
  const study = localStudyRepository(null, { welcomeSeen: true, fullAnki: true });
  await study.setDeckActivations([{ deckId: GYM_DECK, active: true }]);
  const now = Date.now();
  const due = new Date(now - DAY).toISOString();
  await study.recordReview(
    answer(card('gym-2', GYM_DECK), null, now, { state: { ...state(now), due } }),
  );
  return study;
}

function counts() {
  const group = screen.getByRole('group', { name: 'Tarjetas que quedan' });
  return [/Nuevas/, /Aprendiendo/, /A repasar/].map((name) =>
    Number(within(group).getByTitle(name.source).textContent.replace(/\D/g, '')),
  );
}

describe('the regions and sources of the gymkana as a deck', () => {
  it('turning off a region stops its new cards, keeps its reviews and is saved', async () => {
    const user = userEvent.setup();
    const study = await student();
    const { router } = renderApp(GYM_PAGE, { api: api(), study });
    const options = await screen.findByRole('region', { name: 'Opciones' });
    expect(options).toHaveTextContent(
      'Las nuevas de la gymkana salen de las regiones y fuentes que elijas; lo que ya viste sigue saliendo a repaso.',
    );
    const neck = within(options).getByRole('switch', { name: 'Cuello' });
    const orbit = within(options).getByRole('switch', { name: 'Órbita' });
    await waitFor(() => expect(neck).toBeEnabled());
    expect(neck).toBeChecked();
    expect(within(options).getByRole('switch', { name: 'Modelos' })).toBeChecked();
    const today = screen.getByRole('group', { name: 'Hoy en la gymkana' });
    await waitFor(() => expect(today).toHaveTextContent(/2 nuevas/));
    expect(today).toHaveTextContent(/1 repaso/);

    await user.click(neck);
    await waitFor(async () =>
      expect(await study.assessmentSettings()).toEqual([
        expect.objectContaining({ deckId: ASSESSMENT_DECK, regions: ['orbita'] }),
      ]),
    );
    await waitFor(() => expect(today).toHaveTextContent(/1 nueva\b/));
    expect(today).toHaveTextContent(/1 repaso/);
    // The last one on cannot be turned off.
    expect(orbit).toBeChecked();
    expect(orbit).toBeDisabled();
    expect(neck).not.toBeChecked();

    // The queue: the station of the orbit is the only new one, and the neck's review still comes.
    await act(() => router.navigate(STUDY));
    await waitFor(() => expect(counts()).toEqual([1, 0, 1]));
  });

  it('saves the sources apart; a saved region that no longer exists counts as none chosen', async () => {
    const user = userEvent.setup();
    const study = await student();
    await study.saveAssessmentSetting({
      deckId: ASSESSMENT_DECK,
      newPerDay: null,
      regions: ['mano'],
    });
    renderApp(GYM_PAGE, { api: api(), study });
    const options = await screen.findByRole('region', { name: 'Opciones' });
    const models = within(options).getByRole('switch', { name: 'Modelos' });
    await waitFor(() => expect(models).toBeEnabled());
    expect(within(options).getByRole('switch', { name: 'Órbita' })).toBeChecked();
    expect(within(options).getByRole('switch', { name: 'Cuello' })).toBeChecked();
    await user.click(models);
    await waitFor(async () =>
      expect(await study.assessmentSettings()).toEqual([
        expect.objectContaining({ regions: ['mano'], sources: ['Atlas'] }),
      ]),
    );
    const today = screen.getByRole('group', { name: 'Hoy en la gymkana' });
    await waitFor(() => expect(today).toHaveTextContent(/2 nuevas/));
  });

  it('every one on again is saved as none chosen, so that one added later comes on too', async () => {
    const user = userEvent.setup();
    const study = await student();
    await study.saveAssessmentSetting({
      deckId: ASSESSMENT_DECK,
      newPerDay: null,
      regions: ['orbita'],
    });
    renderApp(GYM_PAGE, { api: api(), study });
    const options = await screen.findByRole('region', { name: 'Opciones' });
    const neck = within(options).getByRole('switch', { name: 'Cuello' });
    await waitFor(() => expect(neck).toBeEnabled());
    expect(neck).not.toBeChecked();
    await user.click(neck);
    await waitFor(async () =>
      expect(await study.assessmentSettings()).toEqual([expect.objectContaining({ regions: [] })]),
    );
    expect(neck).toBeChecked();
    expect(within(options).getByRole('switch', { name: 'Órbita' })).toBeChecked();
  });

  it('says when the regions and sources cannot be saved yet', async () => {
    const user = userEvent.setup();
    const study = await student();
    study.saveAssessmentSetting = () => Promise.reject(new FacetsUnavailableError());
    renderApp(GYM_PAGE, { api: api(), study });
    const options = await screen.findByRole('region', { name: 'Opciones' });
    const neck = within(options).getByRole('switch', { name: 'Cuello' });
    await waitFor(() => expect(neck).toBeEnabled());
    await user.click(neck);
    expect(await within(options).findByRole('alert')).toHaveTextContent(
      'Tu elección de regiones y fuentes todavía no se puede guardar',
    );
    expect(neck).toBeChecked();
  });

  it('keeps its place while the plan loads, with nothing to change yet', async () => {
    const study = await student();
    study.answeredDecks = () => new Promise(() => {});
    renderApp(GYM_PAGE, { api: api(), study });
    const options = await screen.findByRole('region', { name: 'Opciones' });
    expect(within(options).getByRole('switch', { name: 'Cuello' })).toBeDisabled();
    expect(within(options).getByRole('switch', { name: 'Atlas' })).toBeDisabled();
  });

  it('without regions, only the sources; with one source and no regions, nothing to choose', async () => {
    const study = await student();
    const atlas = { label: 'Atlas', tags: ['atlas'] };
    const sourcesOnly = renderApp(GYM_PAGE, {
      api: api({ regions: [], sources: [atlas, { label: 'Modelos', tags: ['modelo'] }] }),
      study,
    });
    let options = await screen.findByRole('region', { name: 'Opciones' });
    expect(within(options).getByRole('group', { name: 'Fuente de las imágenes' })).toHaveClass(
      'mt-3',
    );
    expect(within(options).queryByRole('group', { name: 'Regiones' })).toBeNull();
    sourcesOnly.unmount();

    renderApp(GYM_PAGE, { api: api({ regions: [], sources: [atlas] }), study });
    options = await screen.findByRole('region', { name: 'Opciones' });
    expect(within(options).queryByRole('switch', { name: 'Atlas' })).toBeNull();
    expect(options).not.toHaveTextContent('Las nuevas de la gymkana salen de las regiones');
  });
});
