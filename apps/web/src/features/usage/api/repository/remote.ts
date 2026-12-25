// The usage events through the API (record_activity()): a batch sent while the page hides still arrives.
import { ACTIVITY_RPC } from '@qv/schema/user';
import { fromDatabase } from '../../../../shared/lib/json';
import type { StudentDataClient } from '../../../../shared/lib/studentData';
import type { ActivityRepository } from './port';

export function remoteActivityRepository(client: StudentDataClient): ActivityRepository {
  return {
    async record(events, { keepalive }) {
      if (!client.user()) return 0;
      const r = await client.call('record_activity', { p: { events } }, { keepalive });
      if (r.error) throw new Error(`record_activity: ${r.status}`);
      return fromDatabase('record_activity', ACTIVITY_RPC.record_activity.returns, r.data);
    },
  };
}
