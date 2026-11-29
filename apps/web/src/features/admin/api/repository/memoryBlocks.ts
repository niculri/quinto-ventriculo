// The rules of the block list of the in-memory administration repository, as block_emails() and unblock_emails()
// apply them.
import { blankToNull } from '../../../../shared/lib/blankToNull';
import { settle } from '../../../../shared/lib/settle';
import { AccessError, MAX_EMAILS, normalizeEmail } from './model';
import { refusalOf } from './memoryInvites';
import type {
  AccessBlocked,
  AccessInvite,
  AccessReport,
  BlockResult,
  UnblockResult,
} from './model';
import type { AdminRepository } from './port';

const TOO_MANY = `A lo más ${MAX_EMAILS} correos por vez.`;

/** The list with the new ones added (never an administrator), and what became of each email, in the order it checks. */
function addBlocks(
  blocked: AccessBlocked[],
  { emails, reason }: { emails: string[]; reason: string | null },
  context: { by: string; admins: ReadonlySet<string>; accounts: ReadonlySet<string> },
): { result: BlockResult; next: AccessBlocked[] } {
  const why = blankToNull(reason?.trim());
  if (emails.length > MAX_EMAILS) throw new AccessError(TOO_MANY);
  if (why && Array.from(why).length > 200) {
    throw new AccessError('El motivo tiene a lo más 200 letras.');
  }
  const result: BlockResult = {
    blocked: [],
    already: [],
    rejected: [],
    keptAdmins: [],
    sessionsClosed: 0,
  };
  const at = new Date().toISOString();
  const seen = new Set<string>();
  const next = [...blocked];
  for (const raw of emails) {
    const email = normalizeEmail(raw);
    const refusal = refusalOf(email, seen);
    if (refusal) {
      result.rejected.push({ email: refusal === 'empty' ? raw : email, reason: refusal });
      continue;
    }
    seen.add(email);
    if (context.admins.has(email)) result.keptAdmins.push(email);
    else if (next.some((b) => b.email === email)) result.already.push(email);
    else {
      result.blocked.push(email);
      next.push({
        email,
        reason: why,
        blockedBy: context.by,
        blockedAt: at,
        hasAccount: context.accounts.has(email),
      });
    }
  }
  // The demo has no sessions: one for each account now on the list.
  result.sessionsClosed = [...result.blocked, ...result.already].filter((e) =>
    context.accounts.has(e),
  ).length;
  return { result, next: next.sort((a, b) => a.email.localeCompare(b.email)) };
}

/** The list without these emails, and which of them were not on it. */
function removeBlocks(
  blocked: AccessBlocked[],
  emails: string[],
): { result: UnblockResult; next: AccessBlocked[] } {
  if (emails.length > MAX_EMAILS) throw new AccessError(TOO_MANY);
  const asked = [...new Set(emails.map(normalizeEmail).filter(Boolean))].sort();
  const unblocked = asked.filter((e) => blocked.some((b) => b.email === e));
  return {
    next: blocked.filter((b) => !unblocked.includes(b.email)),
    result: { unblocked, notBlocked: asked.filter((e) => !unblocked.includes(e)) },
  };
}

/** The block list kept in memory, next to the invitations and the accounts without one that the repository has. */
export function memoryBlockList(
  initial: AccessBlocked[],
  context: {
    by: string;
    onlyAdmin: () => void;
    invites: () => AccessInvite[];
    strays: AccessReport['accountsWithoutInvite'];
  },
): {
  list: () => AccessBlocked[];
  notBlocked: <T extends { email: string }>(accounts: T[]) => T[];
} & Pick<AdminRepository, 'block' | 'unblock'> {
  let blocked = initial;
  const people = () => {
    const invites = context.invites();
    return {
      by: context.by,
      admins: new Set(invites.filter((i) => i.admin).map((i) => i.email)),
      accounts: new Set([
        ...invites.filter((i) => i.hasAccount).map((i) => i.email),
        ...context.strays.map((a) => a.email),
        ...blocked.filter((b) => b.hasAccount).map((b) => b.email),
      ]),
    };
  };
  return {
    list: () => blocked,
    notBlocked: (accounts) => accounts.filter((a) => !blocked.some((b) => b.email === a.email)),
    block: (input) =>
      settle(() => {
        context.onlyAdmin();
        const { result, next } = addBlocks(blocked, input, people());
        blocked = next;
        return result;
      }),
    unblock: (emails) =>
      settle(() => {
        context.onlyAdmin();
        const { result, next } = removeBlocks(blocked, emails);
        blocked = next;
        return result;
      }),
  };
}
