// Administrators, invitations and the block list kept in the browser, for the demo, the admin mode and the tests.
import type { AdminRepository } from './port';
import { AccessError } from './model';
import type { AccessBlocked, AccessInvite, AccessReport, AccountLabel } from './model';
import {
  addInvites,
  deckImpactOf,
  studiedNotesOf,
  moveInInvites,
  removeFromInvites,
  withAdminSet,
} from './memoryInvites';
import { memoryBlockList } from './memoryBlocks';
import { settle } from '../../../../shared/lib/settle';
import { storageKeys } from '../../../../shared/lib/storage';

const DEMO_INVITES: AccessInvite[] = [
  invite('demo@ug.uchile.cl', 'Equipo', true, true),
  invite('ana.perez@ug.uchile.cl', 'Curso de prueba', false, true),
  invite('luis.soto@ug.uchile.cl', 'Curso de prueba', false, false),
];
/** The made-up accounts of the demo's errors (apps/api/src/dev/demoErrors.ts). */
const DEMO_ACCOUNTS: AccountLabel[] = [
  {
    id: '00000000-0000-4000-8000-0000000000de',
    email: 'demo@ug.uchile.cl',
    name: 'Estudiante de prueba',
  },
  {
    id: '00000000-0000-4000-8000-0000000000a1',
    email: 'ana.perez@ug.uchile.cl',
    name: 'Ana Pérez',
  },
  { id: '00000000-0000-4000-8000-0000000000a2', email: 'luis.soto@ug.uchile.cl', name: null },
];

function invite(email: string, list: string, admin: boolean, hasAccount: boolean): AccessInvite {
  return {
    email,
    list,
    note: null,
    invitedBy: 'demo@ug.uchile.cl',
    invitedAt: '2026-11-01T12:00:00.000Z',
    admin,
    hasAccount,
    lastSeenAt: hasAccount ? '2026-11-07T15:30:00.000Z' : null,
  };
}

/** The demo's invitations in the browser's storage, so a reload keeps them; blocked storage keeps them in memory. */
function storedInvites(storage: Storage | null, initial: AccessInvite[]) {
  const ACCESS = storageKeys.demo.access;
  return {
    read: (): AccessInvite[] => {
      try {
        const kept = storage?.getItem(ACCESS);
        if (kept) return JSON.parse(kept) as AccessInvite[];
      } catch {
        // blocked storage: the defaults
      }
      return initial;
    },
    write: (list: AccessInvite[]) => {
      try {
        storage?.setItem(ACCESS, JSON.stringify(list));
      } catch {
        // blocked storage: they stay in memory
      }
    },
  };
}

export function localAdminRepository(
  options: {
    admin?: boolean;
    storage?: Storage | null;
    email?: string;
    owner?: boolean;
    invites?: AccessInvite[];
    accountsWithoutInvite?: AccessReport['accountsWithoutInvite'];
    openToDomain?: boolean;
    blocked?: AccessBlocked[];
    accounts?: AccountLabel[];
  } = {},
): AdminRepository {
  const kept = storedInvites(options.storage ?? null, options.invites ?? DEMO_INVITES);
  let invites = kept.read();
  const keepInvites = (list: AccessInvite[]) => {
    invites = list;
    kept.write(list);
  };
  const strays = options.accountsWithoutInvite ?? [];
  const admin = options.admin ?? false;
  const openToDomain = options.openToDomain ?? false;
  const onlyAdmin = () => {
    if (!admin) throw new AccessError('Solo para administradores.');
  };
  const forAdmin = <T>(read: () => T) =>
    settle(() => {
      onlyAdmin();
      return read();
    });
  const me = options.email ?? 'demo@ug.uchile.cl';
  const youAreOwner = admin && (options.owner ?? true);
  // The site owner is the administrator, if they are; if not, somebody outside these invitations.
  const ownerEmail = youAreOwner ? me : null;
  const blocks = memoryBlockList(options.blocked ?? [], {
    by: me,
    onlyAdmin,
    invites: () => invites,
    strays,
  });
  const sorted = (list: AccessInvite[]) =>
    [...list].sort((a, b) => a.list.localeCompare(b.list) || a.email.localeCompare(b.email));
  const accessReport = (): AccessReport => {
    const lists = [...new Set(invites.map((i) => i.list))].sort();
    return {
      openToDomain,
      lists: lists.map((list) => ({
        list,
        invited: invites.filter((i) => i.list === list).length,
        withAccount: invites.filter((i) => i.list === list && i.hasAccount).length,
      })),
      invited: sorted(invites),
      accountsWithoutInvite: blocks.notBlocked(strays),
      blocked: blocks.list(),
      owner: ownerEmail,
      youAreOwner,
    };
  };
  const change = <R>(apply: (list: AccessInvite[]) => { result: R; next: AccessInvite[] }) =>
    settle(() => {
      onlyAdmin();
      const { result, next } = apply(invites);
      keepInvites(next);
      return result;
    });
  return {
    isAdmin: () => Promise.resolve(admin),
    accessReport: () =>
      settle(() => {
        onlyAdmin();
        return accessReport();
      }),
    setAdmin: (input) =>
      change((list) =>
        withAdminSet(list, input, { youAreOwner, ownerEmail, blocked: blocks.list() }),
      ),
    invite: (input) => change((list) => addInvites(list, input, me)),
    removeInvites: (target) => change((list) => removeFromInvites(list, target, openToDomain)),
    moveInvites: (moves) => change((list) => moveInInvites(list, moves, me)),
    block: blocks.block,
    unblock: blocks.unblock,
    accountLabels: (ids) =>
      forAdmin(() => (options.accounts ?? DEMO_ACCOUNTS).filter((a) => ids.includes(a.id))),
    deckImpact: (deckIds) => forAdmin(() => deckImpactOf(deckIds)),
    studiedNotes: (noteGuids) => forAdmin(() => studiedNotesOf(noteGuids)),
  };
}
