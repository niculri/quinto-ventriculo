// The API on AWS: the same app as the Worker, with Aurora, S3 and the machine's memory behind its ports.
import type { S3Client } from '@aws-sdk/client-s3';
import type { JWTVerifyGetKey } from 'jose';
import { cloudFrontMediaSigner } from '../adapters/aws/cloudFrontSigner';
import { s3Check, s3Store } from '../adapters/aws/s3';
import { googleIdentity } from '../adapters/google/identity';
import { compressedCache } from '../adapters/memory/compressedCache';
import { memoryRateLimiter } from '../adapters/memory/rateLimit';
import { postgresAccounts } from '../adapters/postgres/accounts';
import { SERVICE, databaseOf } from '../adapters/postgres/call';
import type { Connections } from '../adapters/postgres/call';
import { postgresContentClient, postgresRawRpc } from '../adapters/postgres/contentClient';
import { databaseCheck } from '../adapters/postgres/health';
import { postgresPublishing, withPublications } from '../adapters/postgres/publishing';
import {
  postgresAccessAuditReader,
  postgresDailyFigures,
  postgresErrorsReader,
  postgresEventLog,
  postgresOpensReader,
  postgresReportResolver,
  postgresUsageStore,
} from '../adapters/postgres/usageEvents';
import { postgresTraffic, postgresTrafficReader } from '../adapters/postgres/traffic';
import { postgresStudentData } from '../adapters/postgres/studentData';
import {
  asStudent,
  postgresAccessChecker,
  postgresAdminChecker,
  postgresCardQuality,
  postgresUsageSnapshots,
  postgresUsageStats,
} from '../adapters/postgres/users';
import { supabaseAnnouncementRepository } from '../adapters/supabase/announcements';
import { supabaseRepository } from '../adapters/supabase/content';
import { supabaseContentVersion } from '../adapters/supabase/contentVersion';
import { supabasePlates } from '../adapters/supabase/plates';
import { supabaseSiteSettingsRepository } from '../adapters/supabase/settings';
import { supabaseUnpublishedRepository } from '../adapters/supabase/unpublished';
import { signedSessions } from '../adapters/signed/session';
import { createApp } from '../app';
import { RATE_LIMIT_PERIOD } from '../ports/rateLimit';
import type { ServerMetricsReader } from '../ports/servers';
import type { AwsCostsReader } from '../ports/awsCosts';
import { deepHealth } from '../services/health';
import { MediaSigner } from '../services/mediaSigner';

/** Of each process: the machine has 2 GB for two of them, and twice that while a version takes another's place. */
const CACHE_BYTES = 250 * 1024 * 1024;

export interface ApiSettings {
  content: Connections;
  users: Connections;
  s3: S3Client;
  mediaBucket: string;
  /** Legacy HMAC secret when CloudFront Key Groups are not configured. */
  mediaSecret?: string;
  /** CloudFront Key Group credentials (RSA-SHA1); preferred over `mediaSecret` on AWS. */
  mediaSigning?: { keyPairId: string; privateKey: string };
  version: string;
  /** The site as the browsers see it. */
  origin: string;
  /** What signs the sessions. */
  sessionSecret: string;
  /** The OAuth client of Google that the web's button uses too. */
  googleClientId: string;
  googleKeys?: JWTVerifyGetKey;
  /** What AWS measures of the site; without it, the panel has no «Servidores». */
  serverMetrics?: ServerMetricsReader;
  awsCostsReader?: AwsCostsReader;
  /** Without it, nobody uploads material. */
  importKey?: string;
}

/** «203.0.113.7:4711» or «2001:db8::1:4711»: CloudFront adds the port, and writes over what a visitor sends. */
export const cloudFrontAddress = (header: (name: string) => string | undefined) =>
  header('CloudFront-Viewer-Address')?.replace(/:\d+$/, '');

const seconds = () => Math.floor(Date.now() / 1000);
const limit = (requests: number) => memoryRateLimiter(requests, RATE_LIMIT_PERIOD, seconds);

/** The repositories of the content, without `releases`: publishing the whole draft would undo what goes by pieces. The empty strings are Supabase's address and key, which their client replaces. */
function contentOf(connections: Connections) {
  const db = databaseOf(connections);
  const client = postgresContentClient(db);
  const publishing = postgresPublishing(db);
  const raw = { public: postgresRawRpc(db, 'public'), draft: postgresRawRpc(db, 'draft') };
  return {
    db,
    ports: {
      repository: supabaseRepository('', '', 'public', client, raw.public),
      preview: supabaseRepository('', '', 'draft', client, raw.draft),
      plates: supabasePlates('', '', 'public', client, raw.public),
      platesPreview: supabasePlates('', '', 'draft', client, raw.draft),
      platesImporter: {
        call: async (fn: string, args: Record<string, unknown>) =>
          JSON.parse(await db.call(SERVICE, 'public', fn, args)) as unknown,
      },
      announcements: supabaseAnnouncementRepository('', '', client),
      settings: supabaseSiteSettingsRepository('', '', client),
      unpublished: supabaseUnpublishedRepository('', '', client),
      publishing,
      contentVersion: withPublications(supabaseContentVersion(client), publishing),
    },
  };
}

function usersOf(connections: Connections) {
  const db = databaseOf(connections);
  const ask = asStudent(db);
  const events = postgresEventLog(db);
  const traffic = postgresTraffic(db);
  return {
    db,
    /** `all`: also the traffic of the minute that is still being counted. */
    flush: (all: boolean) => Promise.all([events.flush(), traffic.flush(all)]),
    ports: {
      access: postgresAccessChecker(ask),
      studentData: postgresStudentData(db),
      admins: postgresAdminChecker(ask),
      cardQuality: postgresCardQuality(ask),
      usageStats: postgresUsageStats(ask),
      usageSnapshots: postgresUsageSnapshots(ask),
      usageCloudflare: postgresUsageStore(db),
      usageOpens: postgresOpensReader(db),
      dailyFigures: postgresDailyFigures(db),
      traffic: traffic.meter,
      trafficReader: postgresTrafficReader(db),
      usageEvents: events.usage,
      clientErrors: events.errors,
      clientErrorsReader: postgresErrorsReader(db),
      accessAudit: events.access,
      accessAuditReader: postgresAccessAuditReader(db),
      reportResolver: postgresReportResolver(db),
    },
  };
}

export function awsApi(op: ApiSettings) {
  const content = contentOf(op.content);
  const users = usersOf(op.users);
  const media = s3Store(op.s3, op.mediaBucket);
  const sessions = signedSessions(op.sessionSecret);
  const app = createApp({
    ...content.ports,
    ...users.ports,
    verifier: sessions,
    signIn: {
      google: googleIdentity(op.googleClientId, op.googleKeys),
      accounts: postgresAccounts(users.db),
      tokens: sessions,
    },
    ...(op.importKey ? { importKey: op.importKey } : {}),
    ...(op.serverMetrics ? { serverMetrics: op.serverMetrics } : {}),
    ...(op.awsCostsReader ? { awsCostsReader: op.awsCostsReader } : {}),
    media,
    /* v8 ignore next 7 -- exercised directly by cloudFrontSigner.test.ts */
    signer: op.mediaSigning
      ? cloudFrontMediaSigner({
          origin: op.origin,
          keyPairId: op.mediaSigning.keyPairId,
          privateKey: op.mediaSigning.privateKey,
        })
      : new MediaSigner(op.mediaSecret ?? ''),
    version: op.version,
    origin: op.origin,
    clientAddress: cloudFrontAddress,
    contentCache: compressedCache(CACHE_BYTES, seconds),
    // The Worker's limits (`ratelimits` in wrangler.jsonc), for each process: they stop an abuse, not a count.
    studentRateLimit: limit(300),
    addressRateLimit: limit(1000),
    mediaRateLimit: limit(10_000),
    deepHealth: deepHealth({
      users: databaseCheck(users.db, 'health'),
      content: databaseCheck(content.db, 'site_settings'),
      media: s3Check(media),
    }),
  });
  return {
    app,
    flush: async (all = false) => {
      await users.flush(all);
    },
  };
}
