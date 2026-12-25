// Administrators and invitations: their domain, the port, the adapter over the API and the in-memory repository.
export { AccessError, MAX_EMAILS, normalizeEmail } from './model';
export type {
  AccessBlocked,
  AccessInvite,
  AccountLabel,
  AccessReport,
  BlockResult,
  InviteRejection,
  InviteResult,
  MoveResult,
  RemoveResult,
  SetAdminResult,
  UnblockResult,
} from './model';
export type { AdminRepository } from './port';
export { remoteAdminRepository } from './remote';
export { localAdminRepository } from './memory';
