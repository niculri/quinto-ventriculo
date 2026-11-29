// Tests the card to start a round: how many questions it takes, the choices of a round, the filters with their
// numbers and the link to the statistics.
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { restorePreferences } from '@qv/quiz';
import type { Preferences } from '@qv/quiz';
import { WEEKS_DETAIL, WEEKS_SECTION } from '../../../../test/fixtures/quizWeeks';
import type { Records } from '../../model/selection';
import { StartForm } from '../StartForm';

const all = restorePreferences(null, ['c25', 'c24'], ['s09', 's10', 's11']);
const seen: Records = new Map([['a1', { seen: true, everWrong: true, lastWrong: true }]]);

function show(preferences: Preferences, records: Records = seen, replacing = false) {
  const onChoose = vi.fn<(p: Preferences) => void>();
  const onStart = vi.fn<(p: Preferences) => void>();
  render(
    <MemoryRouter>
      <StartForm
        section={WEEKS_SECTION}
        detail={WEEKS_DETAIL}
        preferences={preferences}
        records={records}
        replacing={replacing}
        stats="/tests/x/stats"
        onChoose={onChoose}
        onStart={onStart}
      />
    </MemoryRouter>,
  );
  return { onChoose, onStart };
}

describe('StartForm', () => {
  it('«Comenzar» with all the questions, and «Estadísticas» beside it', async () => {
    const { onStart } = show(all);
    expect(screen.getByText('8 preguntas elegidas')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Estadísticas' })).toHaveAttribute(
      'href',
      '/tests/x/stats',
    );
    await userEvent.setup().click(screen.getByRole('button', { name: 'Comenzar' }));
    expect(onStart).toHaveBeenCalledWith(all);
  });

  it('over a round halfway, «Empezar otra», which says it is discarded', async () => {
    const { onStart } = show(all, seen, true);
    expect(screen.queryByRole('button', { name: 'Comenzar' })).toBeNull();
    expect(screen.getByText('La ronda a medias se descarta.')).toBeInTheDocument();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Empezar otra' }));
    expect(onStart).toHaveBeenCalledWith(all);
    document.body.innerHTML = '';
    show(all);
    expect(screen.queryByText('La ronda a medias se descarta.')).toBeNull();
  });

  it('«Cuáles» and the weeks narrow it; a round of fewer says how many of how many', () => {
    show({ ...all, count: 10, only: 'unseen' });
    expect(screen.getByText('7 preguntas elegidas')).toBeInTheDocument();
    document.body.innerHTML = '';
    show({ ...all, count: 3, units: ['s10', 's11'] });
    expect(screen.getByText('3 de 5 preguntas elegidas')).toBeInTheDocument();
  });

  it('nothing chosen, or what was answered unknown: «Comenzar» waits', () => {
    show({ ...all, units: [] });
    // Its place keeps the longest texts, unseen.
    const shown = { ignore: '[aria-hidden="true"]' };
    expect(screen.getByText('Ninguna pregunta con lo elegido.', shown)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Comenzar' })).toBeDisabled();
    document.body.innerHTML = '';
    show({ ...all, only: 'wrong' }, null);
    expect(screen.getByText('No se pudo leer lo que ya respondiste.', shown)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Comenzar' })).toBeDisabled();
  });

  it('the groups and the weeks, each with what it adds of all it has', async () => {
    const { onChoose } = show({ ...all, only: 'unseen', units: ['s09'] });
    const groups = screen.getByRole('group', { name: 'Qué certámenes' });
    expect(within(groups).getByText('Pauta inventada')).toBeInTheDocument();
    // Each number twice: under the label on a phone, at the end of the row from `sm`.
    expect(within(groups).getAllByText('1 de 4 preguntas')).toHaveLength(4);
    const weeks = screen.getByRole('group', { name: 'Semana' });
    expect(within(weeks).getAllByText('2 de 3 preguntas')).toHaveLength(2);
    expect(within(weeks).getAllByText('3 preguntas')).toHaveLength(2);
    await userEvent.setup().click(within(weeks).getByRole('switch', { name: 'S11 · Codo' }));
    expect(onChoose).toHaveBeenCalledWith({ ...all, only: 'unseen', units: ['s09', 's11'] });
    await userEvent.setup().click(within(groups).getByRole('switch', { name: 'Certamen 2025' }));
    expect(onChoose).toHaveBeenLastCalledWith({
      ...all,
      only: 'unseen',
      units: ['s09'],
      groups: ['c24'],
    });
  });

  it('how many, which ones and the time are lists of the site', async () => {
    const user = userEvent.setup();
    const { onChoose } = show(all);
    await user.click(screen.getByRole('button', { name: /Preguntas por ronda/ }));
    await user.click(await screen.findByRole('menuitemradio', { name: '20' }));
    expect(onChoose).toHaveBeenLastCalledWith({ ...all, count: 20 });
    await user.click(screen.getByRole('button', { name: /Cuáles preguntas/ }));
    await user.click(
      await screen.findByRole('menuitemradio', { name: 'Las que no he respondido' }),
    );
    expect(onChoose).toHaveBeenLastCalledWith({ ...all, only: 'unseen' });
    await user.click(screen.getByRole('button', { name: /Tiempo por pregunta/ }));
    await user.click(await screen.findByRole('menuitemradio', { name: '60 segundos' }));
    expect(onChoose).toHaveBeenLastCalledWith({ ...all, seconds: 60 });
  });
});
