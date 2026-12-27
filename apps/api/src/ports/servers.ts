// What the cloud measures of the site: its entrance, the API's machine and the database.
import type { ServersReport } from '@qv/schema/http';

export interface Steps {
  /** The first one, in milliseconds. */
  from: number;
  seconds: number;
  count: number;
}

export interface ServerMetricsReader {
  /** A part that cannot be read is null. */
  read(steps: Steps): Promise<Pick<ServersReport, 'site' | 'machine' | 'database'>>;
}

export const NO_SERVER_METRICS: ServerMetricsReader = {
  read: () => Promise.reject(new Error('The metrics of the servers are not configured')),
};
