// The account, through the API: accepting the terms, entering (which cancels a requested deletion), downloading
// the data and asking to delete it. The database decides, from the caller's token and open session.
import { databaseError } from '@qv/schema/database';
import { ACCOUNT_RPC } from '@qv/schema/user';
import { fromDatabase } from '../../../../shared/lib/json';
import type { Reply, StudentDataClient } from '../../../../shared/lib/studentData';
import type { AccountRepository } from './port';
import { AccountError, MESSAGES } from './model';

/** The database's refusal carries the code as its message. */
export function accountError(e: unknown): AccountError {
  if (e instanceof AccountError) return e;
  const error = databaseError({
    message: e && typeof e === 'object' && 'message' in e ? String(e.message) : '',
  });
  const code = (['session_closed', 'email_mismatch', 'admin_account'] as const).find((c) =>
    error.says(c),
  );
  return new AccountError(code ?? 'unknown', MESSAGES[code ?? 'unknown']);
}

function answered<T>(reply: Reply<T>): T {
  if (reply.error) throw accountError(reply.error);
  return reply.data;
}

export function remoteAccountRepository(client: StudentDataClient): AccountRepository {
  return {
    async resume(versions) {
      const r = fromDatabase(
        'resume_account',
        ACCOUNT_RPC.resume_account.returns,
        answered(
          await client.call('resume_account', {
            terms_version: versions.terms,
            privacy_version: versions.privacy,
          }),
        ),
      );
      return {
        accepted: r.accepted
          ? {
              terms: r.accepted.terms_version,
              privacy: r.accepted.privacy_version,
              acceptedAt: r.accepted.accepted_at,
            }
          : null,
        deletionCancelled: r.deletion_cancelled,
      };
    },
    async accept(versions) {
      const r = fromDatabase(
        'accept_legal',
        ACCOUNT_RPC.accept_legal.returns,
        answered(
          await client.call('accept_legal', {
            terms_version: versions.terms,
            privacy_version: versions.privacy,
          }),
        ),
      );
      return { acceptedAt: r.accepted_at };
    },
    async exportData() {
      if (!client.user()) throw new AccountError('session_closed', MESSAGES.session_closed);
      const data = answered(await client.file('export_my_data'));
      return new Blob([data], { type: 'application/json' });
    },
    async requestDeletion(email) {
      const r = fromDatabase(
        'request_account_deletion',
        ACCOUNT_RPC.request_account_deletion.returns,
        answered(await client.call('request_account_deletion', { confirm_email: email })),
      );
      return { deleteAfter: r.delete_after };
    },
  };
}
