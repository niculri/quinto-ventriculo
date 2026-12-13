// The users' database figures of «Uso» (`admin_usage()` and `admin_atlas_usage()`), asked with the administrator's own
// token.
import type { Database } from '@qv/db-types/users';
import type { UsageStatsSource } from '../../ports/usage';

type Functions = Database['public']['Functions'];

export function supabaseUsageStats(op: {
  supabaseUrl: string;
  publishableKey: string;
  fetch?: typeof fetch;
}): UsageStatsSource {
  const base = op.supabaseUrl.replace(/\/+$/, '');
  const doFetch = op.fetch ?? fetch;
  // By fetch, not supabase-js: the administrator's own token, from a Worker that keeps no client per session.
  const call = async (fn: keyof Functions, token: string, args: object) => {
    const r = await doFetch(`${base}/rest/v1/rpc/${fn}`, {
      method: 'POST',
      headers: {
        apikey: op.publishableKey,
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(args),
    });
    if (!r.ok) throw new Error(`${fn}: ${r.status}`);
    return r.json();
  };
  return {
    // `exact`: the lists from 1 student; without it a database keeps those of 5 or more, for the Worker of before.
    stats: (token, groups) =>
      call('admin_usage', token, {
        p: { ...groups, exact: true },
      } satisfies Functions['admin_usage']['Args']),
    atlas: (token) => call('admin_atlas_usage', token, {}),
  };
}
