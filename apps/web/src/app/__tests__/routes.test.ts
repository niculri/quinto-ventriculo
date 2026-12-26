// Tests the site map: a page whose code does not arrive (a deploy that removed it, or no network) shows the route's error,
// and only the public pages may be indexed.
import { screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderApp } from '../../test/render';

vi.mock('../../features/help/pages/HelpPage', () => {
  throw new Error('Failed to fetch dynamically imported module');
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('the routes', () => {
  it('a page whose code does not arrive says so with «Recargar» and the way home, instead of the router’s own', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    renderApp('/help');
    expect(await screen.findByText('Algo salió mal')).toBeInTheDocument();
    expect(
      screen.getByText('Recarga la página. Si sigue pasando, vuelve al inicio.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Recargar' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Volver al inicio' })).toHaveAttribute('href', '/home');
  });

  it.each([
    ['/', false],
    ['/privacy', false],
    ['/terms/', false],
    ['/about', false],
    ['/licenses', false],
    ['/?notice=deletion', true],
    ['/home', true],
    ['/auth/callback', true],
  ])('%s asks not to be indexed: %s', async (route, noindex) => {
    const robots = () => document.head.querySelector('meta[name="robots"]');
    renderApp(route, { session: null });
    if (noindex) await waitFor(() => expect(robots()).toHaveAttribute('content', 'noindex'));
    else {
      await screen.findAllByRole('heading', { level: 1 });
      expect(robots()).toBeNull();
      const canonical = () => document.head.querySelector('link[rel="canonical"]');
      await waitFor(() =>
        expect(canonical()).toHaveAttribute(
          'href',
          `https://www.quintoventriculo.cl${route.replace(/(.)\/+$/, '$1')}`,
        ),
      );
    }
  });
});
