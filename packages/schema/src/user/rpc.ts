// Every contract of the users database's functions that take or give `jsonb`, by name.
import { z } from 'zod';
import { NoArgs, rpcContract } from '../database/contract';
import { AdminActivityRow, AdminAtlasUsageRow, AdminUsageRow } from '../http/usage';
import { ACCESS_RPC } from './access';
import { ACTIVITY_RPC } from './activity';
import { ACCOUNT_RPC } from './account';
import type { UsersContracts } from './functions';
import { QUIZ_RPC } from './quizProgress';
import { REPORTS_RPC } from './reportsRpc';
import { STUDY_RPC } from './studyRpc';

const Group = z.string().nullable();

/** Called by the Worker with the administrator's token; the API checks its answer with `AdminUsageRow` too. */
const USAGE_RPC = {
  admin_usage: rpcContract(
    z.object({
      p: z
        .object({
          decks: z.record(z.string(), z.tuple([Group, Group, Group])),
          quizzes: z.record(z.string(), z.tuple([Group, Group])),
          /** The lists from 1 student; without it they keep 5 or more, for the Worker of before. */
          exact: z.boolean().optional(),
        })
        .optional(),
    }),
    AdminUsageRow,
  ),
  admin_atlas_usage: rpcContract(NoArgs, AdminAtlasUsageRow),
  admin_activity_report: rpcContract(NoArgs, AdminActivityRow),
} satisfies UsersContracts;

export const USERS_RPC = {
  ...STUDY_RPC,
  ...QUIZ_RPC,
  ...ACCOUNT_RPC,
  ...ACCESS_RPC,
  ...REPORTS_RPC,
  ...USAGE_RPC,
  ...ACTIVITY_RPC,
} satisfies UsersContracts;
