// Constants shared with the databases and the legal pages: `@qv/schema/constants`.
export {
  ACCOUNT_REFUSED_CODE,
  ALLOWED_DOMAIN,
  CONTACT_EMAIL,
  isAllowedEmail,
  SITE_URL,
} from './domain';
export { ACTIVITY_LIMITS, DEVICES } from './activity';
export type { Device } from './activity';
export { CALLOUT_LABELS, calloutLabel } from './callouts';
export {
  ACCOUNT_DELETION_DAYS,
  DATA_CONTROLLER,
  INACTIVE_ACCOUNT_MONTHS,
  LEGAL_VERSIONS,
} from './legal';
export {
  CATEGORIES_OF,
  QUOTE_CONTEXT,
  QUOTE_MAX,
  REPORT_COMMENT_MAX,
  REPORT_LIMITS,
  RESOLUTION_NOTE_MAX,
  RESOLUTION_STATUSES,
} from './reports';
export type { ReportCategory, ReportKind, ResolutionStatus } from './reports';
