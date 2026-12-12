// The usage events in the users database, through record_activity(): by fetch with `keepalive`, so a batch sent while
// the page hides still arrives, with the token kept from the session's last change (nothing to await before it leaves).
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@qv/db-types/users';
import { ACTIVITY_RPC } from '@qv/schema/user';
import { fromDatabase } from '../../../../shared/lib/json';
import type { ActivityRepository } from './port';

type Functions = Database['public']['Functions'];

export function supabaseActivityRepository(
  client: SupabaseClient<Database>,
  project: { url: string; key: string },
): ActivityRepository {
  let token: string | null = null;
  client.auth.onAuthStateChange((_event, session) => {
    token = session?.access_token ?? null;
  });
  const fn: keyof Functions = 'record_activity';
  const url = `${project.url.replace(/\/+$/, '')}/rest/v1/rpc/${fn}`;
  return {
    async record(events, { keepalive }) {
      if (!token) return 0;
      const r = await fetch(url, {
        method: 'POST',
        keepalive,
        headers: {
          apikey: project.key,
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({ p: { events } } satisfies Functions['record_activity']['Args']),
      });
      if (!r.ok) throw new Error(`record_activity: ${r.status}`);
      return fromDatabase(fn, ACTIVITY_RPC.record_activity.returns, await r.json());
    },
  };
}
