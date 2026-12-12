// The port of the usage events: what the Supabase adapter and the in-memory repository both implement.
import type { ActivityEvent } from '@qv/schema/user';

export interface ActivityRepository {
  /**
   * Keeps a batch (at most ACTIVITY_LIMITS.perCall) and says how many it kept. `keepalive`: sent while the page hides,
   * so it has to leave at once and outlive the page.
   */
  record(events: ActivityEvent[], options: { keepalive: boolean }): Promise<number>;
}
