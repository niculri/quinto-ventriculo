// Zod schemas of the site's access as the admin panel shows it: invitations, the block list, administrators and the
// account owner.
import { z } from 'zod';
import { NoArgs, rpcContract } from '../database/contract';
import type { UsersContracts } from './functions';

export const AccessInvite = z.object({
  email: z.string(),
  list: z.string(),
  note: z.string().nullable(),
  invitedBy: z.string().nullable(),
  invitedAt: z.string(),
  admin: z.boolean(),
  hasAccount: z.boolean(),
  /** The last sign-in or the last renewal of a session, whichever came later. */
  lastSeenAt: z.string().nullable(),
});
export type AccessInvite = z.infer<typeof AccessInvite>;

/** Never enters, whether the site is open to the domain or it is invited. */
export const AccessBlocked = z.object({
  email: z.string(),
  reason: z.string().nullable(),
  blockedBy: z.string(),
  blockedAt: z.string(),
  hasAccount: z.boolean(),
});
export type AccessBlocked = z.infer<typeof AccessBlocked>;

export const AccessReport = z.object({
  /** Only read here: with it on, removing an invitation does not take away access, blocking does. */
  openToDomain: z.boolean(),
  lists: z.array(z.object({ list: z.string(), invited: z.number(), withAccount: z.number() })),
  invited: z.array(AccessInvite),
  accountsWithoutInvite: z.array(
    z.object({ email: z.string(), createdAt: z.string(), lastSeenAt: z.string().nullable() }),
  ),
  blocked: z.array(AccessBlocked),
  /** Never removed as an administrator; null until the row is marked. */
  owner: z.string().nullable(),
  youAreOwner: z.boolean(),
});
export type AccessReport = z.infer<typeof AccessReport>;

/** `changed` is false when it already was as asked. */
export const SetAdminResult = z.object({
  email: z.string(),
  admin: z.boolean(),
  changed: z.boolean(),
});
export type SetAdminResult = z.infer<typeof SetAdminResult>;

export const InviteRejection = z.enum(['domain', 'invalid', 'repeated', 'empty']);
export type InviteRejection = z.infer<typeof InviteRejection>;

const RejectedInvite = z.object({ email: z.string(), reason: InviteRejection });

export const InviteResult = z.object({
  added: z.array(z.string()),
  already: z.array(z.string()),
  rejected: z.array(RejectedInvite),
});
export type InviteResult = z.infer<typeof InviteResult>;

export const RemoveResult = z.object({
  removed: z.array(z.string()),
  notInvited: z.array(z.string()),
  keptAdmins: z.array(z.string()),
  sessionsClosed: z.number(),
  openToDomain: z.boolean(),
});
export type RemoveResult = z.infer<typeof RemoveResult>;

/** Each one moved, with the list they left (to undo), and what did not change. */
export const MoveResult = z.object({
  moved: z.array(z.object({ email: z.string(), from: z.string(), to: z.string() })),
  already: z.array(z.string()),
  notInvited: z.array(z.string()),
});
export type MoveResult = z.infer<typeof MoveResult>;

/** An administrator is never blocked: they come back in `keptAdmins`. */
export const BlockResult = z.object({
  blocked: z.array(z.string()),
  already: z.array(z.string()),
  rejected: z.array(RejectedInvite),
  keptAdmins: z.array(z.string()),
  sessionsClosed: z.number(),
});
export type BlockResult = z.infer<typeof BlockResult>;

export const UnblockResult = z.object({
  unblocked: z.array(z.string()),
  notBlocked: z.array(z.string()),
});
export type UnblockResult = z.infer<typeof UnblockResult>;

/**
 * `access_report()` and what `admin_access_report()` adds; a database without the site owner's column lacks those two,
 * one without `last_seen_at` (the last use of the session) only has the last sign-in, and one without the block list
 * has no `blocked`.
 */
export const AccessReportRow = z.object({
  open_to_domain: z.boolean(),
  lists: z.array(z.object({ list: z.string(), invited: z.number(), with_account: z.number() })),
  invited: z.array(
    z.object({
      email: z.string(),
      list: z.string(),
      note: z.string().nullable(),
      invited_by: z.string().nullable(),
      invited_at: z.string(),
      admin: z.boolean(),
      has_account: z.boolean(),
      last_sign_in_at: z.string().nullable(),
      last_seen_at: z.string().nullable().optional(),
    }),
  ),
  accounts_without_invite: z.array(
    z.object({
      email: z.string(),
      created_at: z.string(),
      last_sign_in_at: z.string().nullable(),
      last_seen_at: z.string().nullable().optional(),
    }),
  ),
  blocked: z
    .array(
      z.object({
        email: z.string(),
        reason: z.string().nullable(),
        blocked_by: z.string(),
        blocked_at: z.string(),
        has_account: z.boolean(),
      }),
    )
    .optional(),
  owner: z.string().nullable().optional(),
  you_are_owner: z.boolean().optional(),
});
export type AccessReportRow = z.infer<typeof AccessReportRow>;

const Emails = z.array(z.string());

export const ACCESS_RPC = {
  admin_access_report: rpcContract(NoArgs, AccessReportRow),
  admin_invite_emails: rpcContract(
    z.object({ p: z.object({ emails: Emails, list: z.string(), note: z.string().optional() }) }),
    z.object({
      added: z.number(),
      already: z.number(),
      rejected: z.array(RejectedInvite),
      added_emails: Emails,
      already_emails: Emails,
    }),
  ),
  admin_remove_invites: rpcContract(
    z.object({ p: z.union([z.object({ emails: Emails }), z.object({ list: z.string() })]) }),
    z.object({
      removed: Emails,
      not_invited: Emails,
      kept_admins: Emails,
      sessions_closed: z.number(),
      open_to_domain: z.boolean(),
    }),
  ),
  admin_move_invites: rpcContract(
    z.object({
      p: z.object({ moves: z.array(z.object({ email: z.string(), list: z.string() })) }),
    }),
    z.object({
      moved: z.array(z.object({ email: z.string(), from: z.string(), to: z.string() })),
      already: Emails,
      not_invited: Emails,
    }),
  ),
  admin_block_emails: rpcContract(
    z.object({ p: z.object({ emails: Emails, reason: z.string().optional() }) }),
    z.object({
      blocked: Emails,
      already: Emails,
      rejected: z.array(RejectedInvite),
      kept_admins: Emails,
      sessions_closed: z.number(),
    }),
  ),
  admin_unblock_emails: rpcContract(
    z.object({ p: z.object({ emails: Emails }) }),
    z.object({ unblocked: Emails, not_blocked: Emails }),
  ),
  admin_set_admin: rpcContract(
    z.object({ p: z.object({ email: z.string(), admin: z.boolean() }) }),
    SetAdminResult,
  ),
} satisfies UsersContracts;
