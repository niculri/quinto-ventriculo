// Error reports: their domain, the port, the adapter over the API and the in-memory repository.
export { REPORT_MESSAGES, ReportError } from './model';
export type {
  NewReport,
  QueueReport,
  Reporter,
  ReportGroup,
  ReportLocation,
  ReportQueue,
  ReportTarget,
  ResolveInput,
} from './model';
export type { ReportsRepository } from './port';
export { remoteReportsRepository } from './remote';
export { localReportsRepository, placeOf } from './memory';
