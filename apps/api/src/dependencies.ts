// What the API is built from: the four parts it cannot work without and the optional ones, which `resolveDependencies`
// replaces with a null implementation, so that nothing after it asks whether one exists.
import { ANYONE_ALLOWED } from './ports/access';
import { NO_ACCESS_AUDIT_READER, NO_ACCESS_AUDIT_RECORDER } from './ports/accessAudit';
import type { AccessAuditReader, AccessAuditRecorder } from './ports/accessAudit';
import { NO_AWS_COSTS_READER } from './ports/awsCosts';
import type { AwsCostsReader } from './ports/awsCosts';
import { NO_PLATES_IMPORTER } from './ports/platesImport';
import type { PlatesImporter } from './ports/platesImport';
import { NO_REPORT_AUTO_RESOLVER } from './ports/reportResolver';
import type { ReportAutoResolver } from './ports/reportResolver';
import { NO_ANNOUNCEMENTS } from './ports/announcements';
import type { AnnouncementRepository } from './ports/announcements';
import type { AccessChecker } from './ports/access';
import { NO_CARD_QUALITY } from './ports/cardQuality';
import type { CardQualitySource } from './ports/cardQuality';
import { NO_ADMINS } from './ports/admin';
import type { AdminChecker } from './ports/admin';
import { NO_CLIENT_ERRORS, NO_CLIENT_ERRORS_READER } from './ports/clientErrors';
import type { ClientErrorRecorder, ClientErrorsReader } from './ports/clientErrors';
import type { ContentRepository } from './ports/content';
import { NO_CONTENT_CACHE } from './ports/contentCache';
import type { ContentCache } from './ports/contentCache';
import { NO_CONTENT_VERSION } from './ports/contentVersion';
import type { ContentVersionSource } from './ports/contentVersion';
import { NO_DEEP_HEALTH } from './ports/health';
import { NO_SERVER_METRICS } from './ports/servers';
import type { ServerMetricsReader } from './ports/servers';
import { NO_TRAFFIC, NO_TRAFFIC_READER } from './ports/traffic';
import type { TrafficMeter, TrafficReader } from './ports/traffic';
import type { DeepHealth } from './ports/health';
import type { MediaStore } from './ports/media';
import { NO_PLATES } from './ports/plates';
import type { PlateRepository } from './ports/plates';
import { NO_PUBLISHING } from './ports/publishing';
import type { Publishing } from './ports/publishing';
import { NO_RATE_LIMIT } from './ports/rateLimit';
import type { RateLimiter } from './ports/rateLimit';
import { NO_RELEASES } from './ports/releases';
import type { ReleaseRepository } from './ports/releases';
import type { SessionVerifier } from './ports/session';
import { NO_SIGN_IN } from './ports/signIn';
import type { SignIn } from './ports/signIn';
import { NO_SETTINGS_REPOSITORY } from './ports/settings';
import type { SiteSettingsRepository } from './ports/settings';
import { NO_STUDENT_DATA } from './ports/studentData';
import type { StudentData } from './ports/studentData';
import { NO_UNPUBLISHED } from './ports/unpublished';
import type { UnpublishedRepository } from './ports/unpublished';
import {
  NO_USAGE_CLOUDFLARE_STORE,
  NO_USAGE_EVENTS,
  NO_USAGE_OPENS,
  NO_USAGE_STATS,
  NO_DAILY_FIGURES,
} from './ports/usage';
import type {
  UsageCloudflareStore,
  UsageOpensReader,
  UsageRecorder,
  UsageSnapshots,
  UsageStatsSource,
  DailyFiguresReader,
} from './ports/usage';
import { liveUsageSnapshots } from './services/liveUsageSnapshots';
import type { MediaUrlSigner } from './services/mediaSigner';

export interface AppOptions {
  verifier: SessionVerifier;
  repository: ContentRepository;
  media: MediaStore;
  signer: MediaUrlSigner;
  now?: () => number;
  /** The draft the administrators see in the admin mode. */
  preview?: ContentRepository;
  /** «Atlas anatomía», published and in the draft. */
  plates?: PlateRepository;
  platesPreview?: PlateRepository;
  access?: AccessChecker;
  admins?: AdminChecker;
  releases?: ReleaseRepository;
  /** «Publicaciones» piece by piece, in AWS. */
  publishing?: Publishing;
  /** What the importer sends to upload; without it, nobody uploads. */
  importKey?: string;
  announcements?: AnnouncementRepository;
  settings?: SiteSettingsRepository;
  unpublished?: UnpublishedRepository;
  version?: string;
  /** The address of who asks, from the headers of whoever is in front (Cloudflare's by default). */
  clientAddress?: (header: (name: string) => string | undefined) => string | undefined;
  /** The site's origin as the browsers see it; without it, the request's own. */
  origin?: string;
  usageStats?: UsageStatsSource;
  usageOpens?: UsageOpensReader | null;
  usageEvents?: UsageRecorder;
  /** «Uso» as the users' database keeps it; without it, computed on each visit with `usageStats`. */
  usageSnapshots?: UsageSnapshots;
  /** The Cloudflare part of «Uso» as the cron keeps it; without it, read from Cloudflare on each visit. */
  usageCloudflare?: UsageCloudflareStore;
  cardQuality?: CardQualitySource;
  /** Seconds the summary of a deck's cards is kept (60 by default). */
  cardQualityTtl?: number;
  /** Milliseconds a read of the settings is kept (3000 by default); a change through the panel drops it at once. */
  settingsTtl?: number;
  /** What changes when the students' material does: without it, the material always goes in full. */
  contentVersion?: ContentVersionSource;
  /** Milliseconds the content version is kept (3000 by default); publishing or undoing here drops it at once. */
  contentVersionTtl?: number;
  /** The students' answers of the material, shared by all of them (the Cache API in the Worker). */
  contentCache?: ContentCache;
  /** Seconds an answer is kept there at most (900 by default), and never past the hour its images were signed for. */
  contentCacheTtl?: number;
  /** What the web asks of the student's own data. */
  studentData?: StudentData;
  /** The site's own login; without it (Supabase signs the sessions), only `Authorization` says who asks. */
  signIn?: SignIn;
  clientErrors?: ClientErrorRecorder;
  clientErrorsReader?: ClientErrorsReader | null;
  accessAudit?: AccessAuditRecorder;
  accessAuditReader?: AccessAuditReader | null;
  awsCostsReader?: AwsCostsReader | null;
  platesImporter?: PlatesImporter | null;
  reportResolver?: ReportAutoResolver;
  dailyFigures?: DailyFiguresReader;
  /** «Servidores»: what AWS measures, and what the API measures of itself. */
  serverMetrics?: ServerMetricsReader;
  traffic?: TrafficMeter;
  trafficReader?: TrafficReader;
  deepHealth?: DeepHealth;
  /** Keyed by the student's id, on every request whose token verifies. */
  studentRateLimit?: RateLimiter;
  /** Keyed by the visitor's address, on every other request (no token, or one that does not verify)… */
  addressRateLimit?: RateLimiter;
  /** …but the signed images, which no <img> can tie to a student: by address too, with a limit of their own. */
  mediaRateLimit?: RateLimiter;
}

/** Which of the optional parts were given: a null implementation stands for the rest. */
interface Configured {
  releases: boolean;
  publishing: boolean;
  announcements: boolean;
  contentVersion: boolean;
  settings: boolean;
  signIn: boolean;
  unpublished: boolean;
  usageStats: boolean;
  cardQuality: boolean;
  usageOpens: boolean;
  usageEvents: boolean;
  clientErrorsReader: boolean;
  accessAuditReader: boolean;
  awsCostsReader: boolean;
  platesImporter: boolean;
  dailyFigures: boolean;
  serverMetrics: boolean;
  deepHealth: boolean;
}

export interface Dependencies {
  verifier: SessionVerifier;
  repository: ContentRepository;
  media: MediaStore;
  signer: MediaUrlSigner;
  now: () => number;
  preview: ContentRepository | null;
  plates: PlateRepository;
  platesPreview: PlateRepository;
  access: AccessChecker;
  admins: AdminChecker;
  releases: ReleaseRepository;
  publishing: Publishing;
  importKey: string | null;
  announcements: AnnouncementRepository;
  settings: SiteSettingsRepository;
  unpublished: UnpublishedRepository;
  version: string | null;
  clientAddress: (header: (name: string) => string | undefined) => string | undefined;
  origin: string | null;
  usageStats: UsageStatsSource;
  usageOpens: UsageOpensReader;
  usageEvents: UsageRecorder;
  usageSnapshots: UsageSnapshots;
  usageCloudflare: UsageCloudflareStore;
  cardQuality: CardQualitySource;
  cardQualityTtl: number;
  settingsTtl: number;
  contentVersion: ContentVersionSource;
  contentVersionTtl: number;
  contentCache: ContentCache;
  contentCacheTtl: number;
  studentData: StudentData;
  signIn: SignIn;
  clientErrors: ClientErrorRecorder;
  clientErrorsReader: ClientErrorsReader;
  accessAudit: AccessAuditRecorder;
  accessAuditReader: AccessAuditReader;
  awsCostsReader: AwsCostsReader;
  platesImporter: PlatesImporter;
  reportResolver: ReportAutoResolver;
  dailyFigures: DailyFiguresReader;
  serverMetrics: ServerMetricsReader;
  traffic: TrafficMeter;
  trafficReader: TrafficReader;
  deepHealth: DeepHealth;
  studentRateLimit: RateLimiter;
  addressRateLimit: RateLimiter;
  mediaRateLimit: RateLimiter;
  configured: Configured;
}

export function resolveDependencies(options: AppOptions): Dependencies {
  const now = options.now ?? (() => Math.floor(Date.now() / 1000));
  const usageStats = options.usageStats ?? NO_USAGE_STATS;
  return {
    verifier: options.verifier,
    repository: options.repository,
    media: options.media,
    signer: options.signer,
    now,
    preview: options.preview ?? null,
    plates: options.plates ?? NO_PLATES,
    platesPreview: options.platesPreview ?? options.plates ?? NO_PLATES,
    access: options.access ?? ANYONE_ALLOWED,
    admins: options.admins ?? NO_ADMINS,
    releases: options.releases ?? NO_RELEASES,
    publishing: options.publishing ?? NO_PUBLISHING,
    importKey: options.importKey ?? null,
    announcements: options.announcements ?? NO_ANNOUNCEMENTS,
    settings: options.settings ?? NO_SETTINGS_REPOSITORY,
    unpublished: options.unpublished ?? NO_UNPUBLISHED,
    version: options.version ?? null,
    clientAddress: options.clientAddress ?? ((header) => header('CF-Connecting-IP')),
    origin: options.origin ?? null,
    usageStats,
    usageOpens: options.usageOpens ?? NO_USAGE_OPENS,
    usageEvents: options.usageEvents ?? NO_USAGE_EVENTS,
    usageSnapshots:
      options.usageSnapshots ??
      liveUsageSnapshots(usageStats, !!options.usageStats, () => now() * 1000),
    usageCloudflare: options.usageCloudflare ?? NO_USAGE_CLOUDFLARE_STORE,
    cardQuality: options.cardQuality ?? NO_CARD_QUALITY,
    cardQualityTtl: options.cardQualityTtl ?? 60,
    settingsTtl: options.settingsTtl ?? 3000,
    contentVersion: options.contentVersion ?? NO_CONTENT_VERSION,
    contentVersionTtl: options.contentVersionTtl ?? 3000,
    contentCache: options.contentCache ?? NO_CONTENT_CACHE,
    contentCacheTtl: options.contentCacheTtl ?? 900,
    studentData: options.studentData ?? NO_STUDENT_DATA,
    signIn: options.signIn ?? NO_SIGN_IN,
    clientErrors: options.clientErrors ?? NO_CLIENT_ERRORS,
    clientErrorsReader: options.clientErrorsReader ?? NO_CLIENT_ERRORS_READER,
    accessAudit: options.accessAudit ?? NO_ACCESS_AUDIT_RECORDER,
    accessAuditReader: options.accessAuditReader ?? NO_ACCESS_AUDIT_READER,
    awsCostsReader: options.awsCostsReader ?? NO_AWS_COSTS_READER,
    platesImporter: options.platesImporter ?? NO_PLATES_IMPORTER,
    reportResolver: options.reportResolver ?? NO_REPORT_AUTO_RESOLVER,
    dailyFigures: options.dailyFigures ?? NO_DAILY_FIGURES,
    serverMetrics: options.serverMetrics ?? NO_SERVER_METRICS,
    traffic: options.traffic ?? NO_TRAFFIC,
    trafficReader: options.trafficReader ?? NO_TRAFFIC_READER,
    deepHealth: options.deepHealth ?? NO_DEEP_HEALTH,
    studentRateLimit: options.studentRateLimit ?? NO_RATE_LIMIT,
    addressRateLimit: options.addressRateLimit ?? NO_RATE_LIMIT,
    mediaRateLimit: options.mediaRateLimit ?? NO_RATE_LIMIT,
    configured: {
      releases: !!options.releases,
      publishing: !!options.publishing,
      announcements: !!options.announcements,
      contentVersion: !!options.contentVersion,
      settings: !!options.settings,
      signIn: !!options.signIn,
      unpublished: !!options.unpublished,
      usageStats: !!options.usageStats,
      cardQuality: !!options.cardQuality,
      usageOpens: !!options.usageOpens,
      usageEvents: !!options.usageEvents,
      clientErrorsReader: !!options.clientErrorsReader,
      accessAuditReader: !!options.accessAuditReader,
      awsCostsReader: !!options.awsCostsReader,
      platesImporter: !!options.platesImporter,
      dailyFigures: !!options.dailyFigures,
      serverMetrics: !!options.serverMetrics,
      deepHealth: !!options.deepHealth,
    },
  };
}
