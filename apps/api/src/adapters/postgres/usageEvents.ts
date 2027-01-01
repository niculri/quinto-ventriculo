// The opens, the searches and the browsers' errors in the users' database: written in groups every few seconds, so that
// no request waits for them, and read back counted for the panel.
import {
  AccessAuditReport,
  ERRORS_SHOWN,
  ERROR_ACCOUNTS_SHOWN,
  ClientErrorGroup,
  DailyFigures,
} from '@qv/schema';
import type { AccessAuditReader, AccessAuditRecorder } from '../../ports/accessAudit';
import type { ReportAutoResolver } from '../../ports/reportResolver';
import type { ClientErrorRecorder, ClientErrorsReader } from '../../ports/clientErrors';
import type {
  DailyFiguresReader,
  OpenCounts,
  UsageCloudflareStore,
  UsageOpensReader,
  UsageRecorder,
} from '../../ports/usage';
import { scrubErrorMessage, scrubStack } from '../../services/clientErrors';
import { SERVICE } from './call';
import type { Database } from './call';

/** What waits to be written; past it, what comes is lost rather than filling the memory while the database is down. */
const MAX_WAITING = 5000;

export interface EventLog {
  usage: UsageRecorder;
  errors: ClientErrorRecorder;
  access: AccessAuditRecorder;
  /** Writes what waits. */
  flush(): Promise<void>;
}

/** `jsonb` takes neither a NUL nor half of a character: one such report would take the whole group with it. */
const writable = (text: string) =>
  text.replaceAll('\u0000', '').replace(/\p{Surrogate}/gu, '\uFFFD');

/** A group that waits; what could not be written goes back to it, for the next time. */
function waitingGroup(write: (group: object[]) => Promise<unknown>) {
  let waiting: object[] = [];
  return {
    add(event: object) {
      if (waiting.length < MAX_WAITING) waiting.push(event);
    },
    async flush() {
      if (!waiting.length) return;
      const group = waiting;
      waiting = [];
      try {
        await write(group);
      } catch (e) {
        console.error(e);
        // With a SQLSTATE the database refused these rows and would again; without one, it was not reached.
        if (!isRefusal(e)) waiting = [...group, ...waiting].slice(0, MAX_WAITING);
      }
    },
  };
}
const isRefusal = (e: unknown) => /^(22|23|42)/.test((e as { code?: string }).code ?? '');

export function postgresEventLog(db: Database): EventLog {
  const writer = (name: 'usage' | 'errors' | 'access') =>
    waitingGroup((group) =>
      db.call(SERVICE, 'panel', 'record_events', {
        p: { usage: [], errors: [], access: [], [name]: group },
      }),
    );
  const usage = writer('usage');
  const errors = writer('errors');
  const access = writer('access');
  const at = () => new Date().toISOString();
  return {
    usage: {
      record(e) {
        usage.add({ at: at(), kind: e.kind, path: e.path.slice(0, 200), context: e.context ?? '' });
      },
    },
    errors: {
      record(e) {
        errors.add({
          at: at(),
          kind: e.kind,
          page: writable(e.page),
          message: writable(scrubErrorMessage(e.message)),
          version: writable(e.version),
          os: e.os,
          browser: e.browser,
          viewport: writable(e.viewport),
          phone: e.phone,
          stack: writable(scrubStack(e.stack)),
          account: e.account,
        });
      },
    },
    access: {
      record(e) {
        access.add({ at: at(), user_id: e.userId, kind: e.kind });
      },
    },
    async flush() {
      await Promise.all([usage.flush(), errors.flush(), access.flush()]);
    },
  };
}

export const postgresAccessAuditReader = (db: Database): AccessAuditReader => ({
  read: async () =>
    AccessAuditReport.parse(JSON.parse(await db.call(SERVICE, 'panel', 'access_audit', {}))),
});

export const postgresReportResolver = (db: Database): ReportAutoResolver => ({
  resolvePublished: async (pieceIds) =>
    Number(
      JSON.parse(
        await db.call(SERVICE, 'panel', 'resolve_reports_for_pieces', {
          piece_ids: [...pieceIds],
        }),
      ),
    ),
});

export const postgresOpensReader = (db: Database): UsageOpensReader => ({
  read: async () => JSON.parse(await db.call(SERVICE, 'panel', 'usage_opens', {})) as OpenCounts,
});

export const postgresDailyFigures = (db: Database): DailyFiguresReader => ({
  read: async () =>
    DailyFigures.array().parse(JSON.parse(await db.call(SERVICE, 'panel', 'daily_figures', {}))),
});

export const postgresErrorsReader = (db: Database): ClientErrorsReader => ({
  async read(days) {
    const text = await db.call(SERVICE, 'panel', 'client_error_groups', {
      days,
      max_groups: ERRORS_SHOWN + 1,
      max_accounts: ERROR_ACCOUNTS_SHOWN,
    });
    return (JSON.parse(text) as unknown[]).flatMap((group) => {
      const g = ClientErrorGroup.safeParse(group);
      if (!g.success) console.error('client_error_groups: unexpected shape');
      return g.success ? [g.data] : [];
    });
  },
});

/** The opens as the scheduled job left them, so that the panel only reads. */
export const postgresUsageStore = (db: Database): UsageCloudflareStore => ({
  get: async () =>
    JSON.parse(await db.call(SERVICE, 'panel', 'admin_result', { name: 'opens' })) as unknown,
  async put(figures) {
    await db.call(SERVICE, 'panel', 'keep_admin_result', { name: 'opens', body: figures });
  },
});
