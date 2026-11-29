// The administrators, invitations and block list domain, its limits and error, and how an email is normalized.

export type {
  AccessBlocked,
  AccessInvite,
  AccessReport,
  BlockResult,
  InviteRejection,
  InviteResult,
  MoveResult,
  RemoveResult,
  SetAdminResult,
  UnblockResult,
} from '@qv/schema/user';

export const MAX_EMAILS = 500;

export type { AccountLabel } from '../../model/clientErrors';

export class AccessError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AccessError';
  }
}

export { normalizeEmail } from '../../../../shared/lib/email';
