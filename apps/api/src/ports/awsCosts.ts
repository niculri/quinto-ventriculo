// AWS Cost Explorer reader port for Administration → Uso «Costos de AWS» (QV-F012).
import type { AwsCostsReport } from '@qv/schema/http';

export interface AwsCostsReader {
  read(): Promise<AwsCostsReport>;
}

export const NO_AWS_COSTS_READER: AwsCostsReader = {
  /* v8 ignore next -- only reached if the route is called without a configured reader */
  read: () => Promise.reject(new Error('aws costs reader not configured')),
};
