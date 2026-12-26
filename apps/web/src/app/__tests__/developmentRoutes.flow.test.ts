// Tests that the pages for development are not in the site that is built. In a file of its own: it loads the routes again,
// and a page asked for after that would come with another copy of the site's modules.
import type { RouteObject } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';

afterEach(() => vi.unstubAllEnvs());

const hasPath = (list: RouteObject[], path: string): boolean =>
  list.some((r) => r.path === path || hasPath(r.children ?? [], path));

describe('the routes of the built site', () => {
  it('the made-up article for looking at the reading exists only in development', async () => {
    const dev = await import('../routes');
    expect(hasPath(dev.routes, 'dev/reading')).toBe(true);
    vi.stubEnv('DEV', false);
    vi.resetModules();
    const built = await import('../routes');
    expect(hasPath(built.routes, 'dev/reading')).toBe(false);
    expect(hasPath(built.routes, 'help')).toBe(true);
  });
});
