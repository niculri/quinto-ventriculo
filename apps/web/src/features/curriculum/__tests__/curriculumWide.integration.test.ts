// The bands' buttons showing how many of their courses are already so, and the curriculum at full width: no menus,
// its size, the details beside the map, the notices, and Escape letting go of the course before leaving.
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { localStudyRepository } from '../../progress/api/repository';
import { fakeApi } from '../../../test/fakes/api';
import { CATALOG } from '../../../test/fixtures/catalog';
import { CURRICULUM } from '../../../test/fixtures/curriculum';
import { renderApp } from '../../../test/render';

afterEach(() => localStorage.clear());

const career = () =>
  renderApp('/courses', {
    api: fakeApi({
      catalog: async () => ({ ...CATALOG, hasCurriculum: true }),
      curriculum: async () => CURRICULUM,
    }),
    study: localStudyRepository(null, { welcomeSeen: true, semester: 2 }),
  });

const FIRST = 'Marcar todo el 1.er semestre como pasado';
const YEAR = 'Marcar todo el Primer año como pasado';

describe('the bands’ buttons', () => {
  it('none, some or all of the semester passed; touching it when all are puts them back', async () => {
    const user = userEvent.setup();
    career();
    const first = await screen.findByRole('button', { name: FIRST });
    const year = screen.getByRole('button', { name: YEAR });
    expect(first).toHaveAttribute('aria-pressed', 'false');
    const square = screen.getByRole('button', { name: 'Química: nuevo. Toca para cambiar' });
    await user.click(square);
    await user.click(screen.getByRole('button', { name: 'Química: cursando. Toca para cambiar' }));
    expect(first).toHaveAttribute('aria-pressed', 'mixed');
    expect(year).toHaveAttribute('aria-pressed', 'mixed');
    await user.click(first);
    expect(first).toHaveAttribute('aria-pressed', 'true');
    expect(year).toHaveAttribute('aria-pressed', 'mixed');
    await user.click(year);
    expect(year).toHaveAttribute('aria-pressed', 'true');
    expect(
      screen.getByRole('button', { name: 'Marcar todo el 2.º semestre como pasado' }),
    ).toHaveAttribute('aria-pressed', 'true');
    await user.click(first);
    expect(first).toHaveAttribute('aria-pressed', 'false');
    expect(year).toHaveAttribute('aria-pressed', 'mixed');
  });

  it('«Cursando» of the semester studied by default starts half pressed: its courses of the site are', async () => {
    career();
    expect(
      await screen.findByRole('button', { name: 'Marcar todo el 2.º semestre como cursando' }),
    ).toHaveAttribute('aria-pressed', 'mixed');
  });
});

describe('the map at full width', () => {
  it('without the site’s menus nor the page’s head, with its size, the details beside it and its notices', async () => {
    const user = userEvent.setup();
    career();
    const quimica = await screen.findByRole('button', { name: /^Química, / });
    await user.click(quimica);
    await user.click(screen.getByRole('button', { name: 'Ver a lo ancho' }));
    expect(screen.queryByRole('heading', { level: 1, name: 'La carrera' })).not.toBeInTheDocument();
    expect(screen.queryByRole('banner')).not.toBeInTheDocument();
    expect(
      screen.queryByRole('complementary', { name: 'Columna derecha' }),
    ).not.toBeInTheDocument();
    expect(quimica).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('heading', { name: 'Necesitas antes' })).toBeInTheDocument();
    expect(screen.getByText('100 %')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Agrandar la malla' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    const smaller = screen.getByRole('button', { name: 'Achicar la malla' });
    for (let i = 0; i < 5; i++) await user.click(smaller);
    expect(screen.getByText('50 %')).toBeInTheDocument();
    expect(smaller).toHaveAttribute('aria-disabled', 'true');
    const map = screen.getByRole('region', { name: 'Malla de la carrera' });
    expect(map.querySelector('[style*="scale(0.5)"]')).not.toBeNull();
    await user.click(screen.getByRole('button', { name: 'Agrandar la malla' }));
    expect(screen.getByText('60 %')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: FIRST }));
    expect(screen.getByRole('status')).toHaveTextContent('1.er semestre: todo pasado.');
    const back = screen.getByRole('button', { name: 'Cerrar la vista a lo ancho' });
    await user.click(back);
    expect(screen.getByRole('heading', { level: 1, name: 'La carrera' })).toBeInTheDocument();
    expect(back).toHaveAccessibleName('Ver a lo ancho');
    expect(back).toHaveFocus();
    expect(quimica.isConnected).toBe(true);
    expect(screen.queryByText('60 %')).not.toBeInTheDocument();
    expect(quimica).toHaveAttribute('aria-pressed', 'true');
  });

  it('Escape first lets go of the course, then leaves; in the page it only lets go', async () => {
    const user = userEvent.setup();
    career();
    const quimica = await screen.findByRole('button', { name: /^Química, / });
    await user.click(screen.getByRole('button', { name: 'Ver a lo ancho' }));
    await user.click(quimica);
    await user.keyboard('{Escape}');
    expect(quimica).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByRole('button', { name: 'Cerrar la vista a lo ancho' })).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.getByRole('button', { name: 'Ver a lo ancho' })).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.getByRole('heading', { level: 1, name: 'La carrera' })).toBeInTheDocument();
  });
});
