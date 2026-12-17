// The users' database figures of «Uso» (`admin_usage()`, `admin_atlas_usage()` and `admin_activity_report()`) and the
// snapshot of them it keeps, asked with the administrator's own token.
import type { Database } from '@qv/db-types/users';
import type { UsageSnapshots, UsageStatsSource } from '../../ports/usage';

type Functions = Database['public']['Functions'];

interface SupabaseOptions {
  supabaseUrl: string;
  publishableKey: string;
  fetch?: typeof fetch;
}

function rpc(op: SupabaseOptions) {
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
  return call;
}

export function supabaseUsageStats(op: SupabaseOptions): UsageStatsSource {
  const call = rpc(op);
  return {
    // `exact`: the lists from 1 student; without it a database keeps those of 5 or more, for the Worker of before.
    stats: (token, groups) =>
      call('admin_usage', token, {
        p: { ...groups, exact: true },
      } satisfies Functions['admin_usage']['Args']),
    atlas: (token) => call('admin_atlas_usage', token, {}),
    activity: (token) => call('admin_activity_report', token, {}),
  };
}

export function supabaseUsageSnapshots(op: SupabaseOptions): UsageSnapshots {
  const call = rpc(op);
  return {
    read: (token) => call('admin_usage_snapshot', token, {}),
    refresh: (token, groups, hash) =>
      call('admin_refresh_usage', token, {
        p: groups,
        p_hash: hash,
      } satisfies Functions['admin_refresh_usage']['Args']),
  };
}
