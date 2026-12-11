// Tests the entry point: it mounts the whole site in #root, at the browser's address, with the services of the build.
import { act, screen, waitFor } from '@testing-library/react';
import type * as ReactDomClient from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';

// The roots the entry point makes, to unmount them before jsdom goes: work left pending would write to a closed window.
const roots = vi.hoisted(() => [] as ReactDomClient.Root[]);
vi.mock('react-dom/client', async (original) => {
  const real = await original<typeof ReactDomClient>();
  return {
    ...real,
    createRoot: (...args: Parameters<typeof real.createRoot>) => {
      const root = real.createRoot(...args);
      roots.push(root);
      return root;
    },
  };
});

afterEach(() => {
  act(() => {
    for (const root of roots.splice(0)) root.unmount();
  });
  document.getElementById('root')?.remove();
  vi.unstubAllEnvs();
  window.localStorage.clear();
});

describe('main', () => {
  it('a demo build mounts the landing page in #root, signed out, with Google’s button armed', async () => {
    vi.stubEnv('VITE_DEMO', '1');
    const root = document.createElement('div');
    root.id = 'root';
    document.body.append(root);
    await import('../main');
    expect(roots).toHaveLength(1);
    await waitFor(() => {
      const google = screen
        .getAllByRole('button', { name: /Entrar con Google/ })
        .find((b) => b.dataset.google === 'demo');
      expect(google && root.contains(google)).toBe(true);
    });
  });
});
