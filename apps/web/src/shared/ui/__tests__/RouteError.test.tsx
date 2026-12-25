// Tests the notice of a page that crashed: it replaces the page, logs the error, offers to reload or go home and is not
// to be indexed.
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RouteError } from '../RouteError';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  sessionStorage.clear();
});

function Broken(): never {
  throw new Error('se rompió');
}

describe('a page that crashed', () => {
  it('shows the notice with its way out home, asks not to be indexed, and logs what happened', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const router = createMemoryRouter([
      { path: '/', element: <Broken />, errorElement: <RouteError /> },
    ]);
    render(<RouterProvider router={router} />);
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Algo salió malRecarga la página. Si sigue pasando, vuelve al inicio.',
    );
    expect(screen.getByRole('link', { name: 'Volver al inicio' })).toHaveAttribute('href', '/home');
    expect(document.head.querySelector('meta[name="robots"]')).toHaveAttribute(
      'content',
      'noindex',
    );
    await waitFor(() =>
      expect(log).toHaveBeenCalledWith(expect.objectContaining({ message: 'se rompió' })),
    );
  });

  it('«Recargar» loads the page again, once', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const reload = vi.fn();
    vi.stubGlobal('location', { href: window.location.href, reload });
    const router = createMemoryRouter([
      { path: '/', element: <Broken />, errorElement: <RouteError /> },
    ]);
    render(<RouterProvider router={router} />);
    await userEvent.click(await screen.findByRole('button', { name: 'Recargar' }));
    expect(reload).toHaveBeenCalledTimes(1);
  });

  describe('because a part of the site was not there', () => {
    /** The page, whose import fails as Vite says it. */
    function open(error = new TypeError('Importing a module script failed.')) {
      vi.spyOn(console, 'error').mockImplementation(() => undefined);
      const reload = vi.fn();
      vi.stubGlobal('location', { href: window.location.href, reload });
      window.dispatchEvent(Object.assign(new Event('vite:preloadError'), { payload: error }));
      const Missing = (): never => {
        throw error;
      };
      const router = createMemoryRouter([
        { path: '/', element: <Missing />, errorElement: <RouteError /> },
      ]);
      render(<RouterProvider router={router} />);
      return reload;
    }

    it('the page loads again by itself, without the notice', async () => {
      const reload = open();
      await waitFor(() => expect(reload).toHaveBeenCalledTimes(1));
      expect(screen.queryByRole('alert')).toBeNull();
    });

    it('if it fails again right after, the notice, without loading it over and over', async () => {
      sessionStorage.setItem('qv-reloaded-at', String(Date.now() - 5000));
      const reload = open();
      expect(await screen.findByRole('alert')).toBeVisible();
      expect(reload).not.toHaveBeenCalled();
    });

    it('without a connection, the notice: loading again would leave no page at all', async () => {
      vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
      const reload = open();
      expect(await screen.findByRole('alert')).toBeVisible();
      expect(reload).not.toHaveBeenCalled();
    });

    it('with something not saved yet, the notice: loading again would lose it', async () => {
      const hold = (e: Event) => e.preventDefault();
      window.addEventListener('beforeunload', hold);
      const reload = open();
      expect(await screen.findByRole('alert')).toBeVisible();
      expect(reload).not.toHaveBeenCalled();
      window.removeEventListener('beforeunload', hold);
    });

    it('where the browser keeps nothing, the notice: it could not know it already did', async () => {
      vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
        throw new Error('blocked');
      });
      const reload = open();
      expect(await screen.findByRole('alert')).toBeVisible();
      expect(reload).not.toHaveBeenCalled();
    });
  });
});
