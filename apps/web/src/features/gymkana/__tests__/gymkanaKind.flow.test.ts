// A writing-mode answer that names the station but not what it is («carótida interna» with an artery and a vein of
// that name): wrong, and the verdict says what was missing, at once, after a reload and at the end.
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GYM_CA, GYM_INDEX, GYM_WRITE, gymkanaApi } from '../../../test/fixtures/gymkana';
import { renderApp } from '../../../test/render';
import { localQuizRepository } from '../../quiz/api/repository';

// The vein is a station of the gymkana but not of the round (priority 3): it still makes «carótida interna» ambiguous.
const api = () =>
  gymkanaApi({
    cardIndex: async () => ({
      ...GYM_INDEX,
      notes: GYM_INDEX.notes.map((n) =>
        n.guid === 'gym-3' ? { ...n, fields: ['', '', 'Vena carótida interna', '3'] } : n,
      ),
    }),
  });

beforeEach(() => {
  vi.spyOn(Math, 'random').mockReturnValue(0.999);
});
afterEach(() => vi.restoreAllMocks());

describe('an answer without what it is', () => {
  it('counts as wrong and says it, also after a reload and at the end', async () => {
    const user = userEvent.setup();
    const quiz = localQuizRepository(null);
    const first = renderApp(GYM_CA, { api: api(), quiz });
    await user.click(await screen.findByRole('button', { name: 'Comenzar' }));
    expect(await screen.findByText('Estación 1 de 2')).toBeInTheDocument();
    await user.type(screen.getByRole('textbox', { name: 'Tu respuesta' }), 'recto lateral');
    await user.click(screen.getByRole('button', { name: 'Responder' }));
    expect(await screen.findByRole('status')).not.toHaveTextContent('Faltó decir');
    await user.click(screen.getByRole('button', { name: 'Siguiente estación' }));

    await user.type(
      await screen.findByRole('textbox', { name: 'Tu respuesta' }),
      'carótida interna',
    );
    await user.click(screen.getByRole('button', { name: 'Responder' }));
    const verdict = await screen.findByRole('status');
    expect(verdict).toHaveTextContent('✗ Mala');
    expect(verdict).toHaveTextContent('Faltó decir qué es: arteria o vena.');
    first.unmount();

    renderApp(GYM_WRITE, { api: api(), quiz });
    expect(await screen.findByText('Faltó decir qué es: arteria o vena.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Ver el resultado' }));
    const rows = within(
      await screen.findByRole('list', { name: 'Estaciones de la ronda' }),
    ).getAllByRole('listitem');
    expect(rows[0]).toHaveTextContent('Arteria carótida interna');
    expect(rows[0]).toHaveTextContent('Faltó decir qué es: arteria o vena.');
  });
});
