// Tests a page of the site's own text: its route, its title, what it says under it, and the index of its sections.
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import { ReadingPage } from '../ReadingPage';

const show = (lead?: string) =>
  render(
    <MemoryRouter>
      <ReadingPage crumbs={[{ label: 'Inicio', to: '/home' }]} title="Ayuda" lead={lead}>
        <h2 id="pasos">Pasos</h2>
      </ReadingPage>
    </MemoryRouter>,
  );

describe('ReadingPage', () => {
  it('the route ends in the page, its title is the only one, and its sections are in the index', () => {
    show('Todo lo que hay que saber.');
    expect(screen.getByRole('navigation', { name: 'Ruta' })).toHaveTextContent('InicioAyuda');
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(screen.getByText('Todo lo que hay que saber.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Índice/ })).toBeInTheDocument();
  });

  it('without a line under the title, the header is the title alone', () => {
    show();
    expect(screen.getByRole('banner').children).toHaveLength(1);
  });
});
