// The health check of a database: one of its functions answers.
import type { HealthCheck } from '../../ports/health';
import { SERVICE } from './call';
import type { Database } from './call';

export const databaseCheck =
  (db: Database, fn: 'health' | 'site_settings'): HealthCheck =>
  async () => {
    await db.call(SERVICE, 'public', fn, {});
  };
