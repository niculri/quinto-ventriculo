// Tests the usage events of the users database: record_activity() by fetch with `keepalive` and the token of the
// session's last change, nothing without a session, and a refusal as an error.
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@qv/db-types/users';
import type { ActivityEvent } from '@qv/schema/user';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { supabaseActivityRepository } from '../supabase';

const PROJECT = { url: 'https://proyecto.supabase.co//', key: 'clave-publica' };
const EVENT: ActivityEvent = {
  kind: 'atlas_search',
  at: '2026-12-12T15:00:00.000Z',
  device: 'tablet',
  books: ['atlas'],
  results: 3,
};

function client() {
  let listener: ((event: string, session: { access_token: string } | null) => void) | null = null;
  const fake = {
    auth: {
      onAuthStateChange: (l: typeof listener) => {
        listener = l;
        return { data: { subscription: { unsubscribe: () => undefined } } };
      },
    },
  } as unknown as SupabaseClient<Database>;
  return {
    fake,
    change: (token: string | null) => listener?.('X', token ? { access_token: token } : null),
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('supabaseActivityRepository', () => {
  it('posts the batch to record_activity with keepalive and the session’s token', async () => {
    const fetch = vi.fn(async () => Response.json(1));
    vi.stubGlobal('fetch', fetch);
    const c = client();
    const repo = supabaseActivityRepository(c.fake, PROJECT);
    c.change('tok');
    expect(await repo.record([EVENT], { keepalive: true })).toBe(1);
    expect(fetch).toHaveBeenCalledWith('https://proyecto.supabase.co/rest/v1/rpc/record_activity', {
      method: 'POST',
      keepalive: true,
      headers: {
        apikey: 'clave-publica',
        Authorization: 'Bearer tok',
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({ p: { events: [EVENT] } }),
    });
  });

  it('without a session it sends nothing', async () => {
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    const c = client();
    const repo = supabaseActivityRepository(c.fake, PROJECT);
    expect(await repo.record([EVENT], { keepalive: false })).toBe(0);
    c.change('tok');
    c.change(null);
    expect(await repo.record([EVENT], { keepalive: false })).toBe(0);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('a refusal is an error with its status', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('{}', { status: 404 })),
    );
    const c = client();
    const repo = supabaseActivityRepository(c.fake, PROJECT);
    c.change('tok');
    await expect(repo.record([EVENT], { keepalive: false })).rejects.toThrow(
      'record_activity: 404',
    );
  });
});
