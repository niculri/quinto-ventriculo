// The deck's screens the gymkana's «Modo Anki» opens go back to the gymkana: studying (its «Volver»), its cards and
// its statistics (their crumbs); opened from elsewhere, to the deck.
import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { GYM_PAGE, gymkanaApi } from '../../../test/fixtures/gymkana';
import { renderApp } from '../../../test/render';

const ANKI = '/semesters/2/courses/anatomia-2/anki/certamen-2';
const crumbs = () => screen.getByRole('navigation', { name: 'Ruta' });

describe('back to the gymkana', () => {
  it('studying from the gymkana: «Volver» goes to its page', async () => {
    renderApp(`${ANKI}/gymkana/study?from=gymkana`, { api: gymkanaApi() });
    expect(await screen.findByRole('link', { name: 'Volver a Gymkana' })).toHaveAttribute(
      'href',
      GYM_PAGE,
    );
  });

  it('studying from elsewhere goes back to the deck, as always', async () => {
    renderApp(`${ANKI}/gymkana/study`, { api: gymkanaApi() });
    expect(
      await screen.findByRole('link', { name: 'Volver a Anatomía II · Certamen 2' }),
    ).toHaveAttribute('href', `${ANKI}/gymkana`);
  });

  it('the stations and the statistics from the gymkana have it in their crumbs', async () => {
    const cards = renderApp(`${ANKI}/gymkana/cards?from=gymkana`, { api: gymkanaApi() });
    expect(
      await screen.findByRole('heading', { name: 'Tarjetas de Certamen 2' }),
    ).toBeInTheDocument();
    expect(within(crumbs()).getByRole('link', { name: 'Gymkana' })).toHaveAttribute(
      'href',
      GYM_PAGE,
    );
    expect(within(crumbs()).queryByRole('link', { name: 'Anki' })).toBeNull();
    cards.unmount();

    renderApp(`${ANKI}/gymkana/stats?from=gymkana`, { api: gymkanaApi() });
    expect(await screen.findByRole('heading', { level: 1 })).toBeInTheDocument();
    expect(within(crumbs()).getByRole('link', { name: 'Gymkana' })).toHaveAttribute(
      'href',
      GYM_PAGE,
    );
  });

  it('the stations from elsewhere keep the deck’s crumbs', async () => {
    renderApp(`${ANKI}/gymkana/cards`, { api: gymkanaApi() });
    expect(
      await screen.findByRole('heading', { name: 'Tarjetas de Certamen 2' }),
    ).toBeInTheDocument();
    expect(within(crumbs()).getByRole('link', { name: 'Anki' })).toBeInTheDocument();
  });
});
