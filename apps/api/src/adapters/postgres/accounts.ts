// The accounts and their sessions in the users' database (db/users/aws, schema `login`).
import { StoredEntry, StoredSession } from '@qv/schema/http';
import type { Accounts } from '../../ports/signIn';
import { SERVICE } from './call';
import type { Database } from './call';
import { remembered } from './remembered';

export function postgresAccounts(db: Database, now = Date.now): Accounts {
  const open = remembered<true>(30, 2000, now);
  const call = async (name: string, args: object) =>
    JSON.parse(await db.call(SERVICE, 'login', name, args)) as unknown;
  return {
    async enter(account, { userAgent, address }) {
      const p = { ...account, user_agent: userAgent, ip: address };
      const entry = StoredEntry.parse(await call('enter', { p }));
      return 'refused' in entry ? entry : entry.user;
    },
    async use(sessionId, userId) {
      const args = { p_session: sessionId, p_user: userId, p_renew: true };
      return StoredSession.nullable().parse(await call('session', args));
    },
    async isOpen(sessionId, userId) {
      const key = `${sessionId} ${userId}`;
      if (open.get(key)) return true;
      const args = { p_session: sessionId, p_user: userId, p_renew: false };
      if ((await call('session', args)) === null) return false;
      open.set(key, true);
      return true;
    },
    async leave(sessionId, userId) {
      await call('leave', { p_session: sessionId, p_user: userId });
      open.clear();
    },
  };
}
