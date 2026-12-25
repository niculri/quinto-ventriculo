// What the API asks the users' database, as the student of the session: whether they may enter, whether they are an
// administrator, and the panel's figures. The token was verified before (../supabase/session.ts).
import { decodeJwt } from 'jose';
import { LEGAL_VERSIONS } from '@qv/schema';
import type { Access, AccessChecker } from '../../ports/access';
import type { AdminChecker } from '../../ports/admin';
import type { CardQualitySource } from '../../ports/cardQuality';
import type { UsageSnapshots, UsageStatsSource } from '../../ports/usage';
import type { Database } from './call';
import { remembered } from './remembered';

export type AskAsStudent = (token: string, fn: string, args?: object) => Promise<unknown>;

export const asStudent =
  (db: Database): AskAsStudent =>
  async (token, fn, args = {}) =>
    JSON.parse(
      await db.call({ role: 'authenticated', claims: decodeJwt(token) }, 'public', fn, args),
    ) as unknown;

const ANSWERS = new Map<unknown, Access>([
  ['allowed', 'allowed'],
  ['not_invited', 'denied'],
  ['signed_out', 'signed_out'],
  ['not_accepted', 'not_accepted'],
]);

/** Fails closed: what cannot be asked, or is not known, is `unknown`. */
export function postgresAccessChecker(ask: AskAsStudent, now = Date.now): AccessChecker {
  const kept = remembered<Access>(30, 2000, now);
  return {
    async check(token) {
      const hit = kept.get(token);
      if (hit) return hit;
      let answer: unknown;
      try {
        answer = await ask(token, 'access_status', {
          terms_version: LEGAL_VERSIONS.terms.version,
          privacy_version: LEGAL_VERSIONS.privacy.version,
        });
      } catch (e) {
        console.error(e);
        return 'unknown';
      }
      const access = ANSWERS.get(answer);
      if (!access) {
        console.error('access_status: unexpected answer');
        return 'unknown';
      }
      // Accepting the terms counts at once.
      if (access !== 'not_accepted') kept.set(token, access);
      return access;
    },
  };
}

export function postgresAdminChecker(ask: AskAsStudent, now = Date.now): AdminChecker {
  const kept = remembered<boolean>(60, 200, now);
  const isAdminNow = async (token: string) => {
    try {
      const admin = (await ask(token, 'is_admin')) === true;
      kept.set(token, admin);
      return admin;
    } catch (e) {
      console.error(e);
      return null;
    }
  };
  return {
    // A failure is «no» and is not remembered.
    isAdmin: async (token) => kept.get(token) ?? (await isAdminNow(token)) ?? false,
    isAdminNow,
  };
}

export const postgresCardQuality = (ask: AskAsStudent): CardQualitySource => ({
  read: (token, scope) => ask(token, 'admin_card_quality', { p: scope }),
});

export const postgresUsageStats = (ask: AskAsStudent): UsageStatsSource => ({
  stats: (token, groups) => ask(token, 'admin_usage', { p: { ...groups, exact: true } }),
  atlas: (token) => ask(token, 'admin_atlas_usage'),
  activity: (token) => ask(token, 'admin_activity_report'),
});

export const postgresUsageSnapshots = (ask: AskAsStudent): UsageSnapshots => ({
  read: (token) => ask(token, 'admin_usage_snapshot'),
  refresh: (token, groups, hash) => ask(token, 'admin_refresh_usage', { p: groups, p_hash: hash }),
});
