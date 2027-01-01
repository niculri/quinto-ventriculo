// Per-student material access audit: batched recording and 7-day anomaly summary (C12).
import type { AccessAuditReport, MaterialKind } from '@qv/schema/http';

export interface AccessEvent {
  userId: string;
  kind: MaterialKind;
}

export interface AccessAuditRecorder {
  record(event: AccessEvent): void;
}

export interface AccessAuditReader {
  read(): Promise<AccessAuditReport>;
}

export const NO_ACCESS_AUDIT_RECORDER: AccessAuditRecorder = {
  record() {
    // nothing to record when not configured
  },
};

export const NO_ACCESS_AUDIT_READER: AccessAuditReader = {
  /* v8 ignore next -- only reached if the route is called without a configured reader */
  read: () => Promise.reject(new Error('access audit reader not configured')),
};
