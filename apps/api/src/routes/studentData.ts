// `POST /api/rpc/:name`: the student's own data. A valid session is enough to ask; what it may do, the database says
// (accepting the terms or deleting the account come before being let in to the material).
import { Hono } from 'hono';
import type { Context } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { API_ROUTES as R } from '@qv/schema/http';
import {
  CARD_SYNC_HEADER,
  CardSync,
  FunctionArgs,
  STUDENT_ROWS,
  isStudentFunction,
  isStudentRows,
} from '@qv/schema/user';
import type { AppContext } from '../context';
import type { AppEnv } from '../env';
import { JSON_TYPE, apiError } from '../http';
import type { StudentAnswer, StudentCaller, StudentData } from '../ports/studentData';

/** Tens of thousands of cards at once (forgetting a course) are some 2 MB. */
const MAX_BODY = 5 * 1024 * 1024;

const tooLarge = (c: Context) =>
  c.json(apiError('invalid_data_request', 'Eso es demasiado para guardarlo de una vez.'), 413);

/** Null when the arguments are not what `name` takes. */
function asked(
  data: StudentData,
  caller: StudentCaller,
  name: string,
  args: unknown,
): Promise<StudentAnswer> | null {
  if (isStudentRows(name)) {
    const parsed = STUDENT_ROWS[name].args.safeParse(args);
    return parsed.success ? data.rows(caller, name, parsed.data) : null;
  }
  const parsed = FunctionArgs.safeParse(args);
  return isStudentFunction(name) && parsed.success ? data.call(caller, name, parsed.data) : null;
}

export function studentDataRoutes({ deps, mw }: AppContext) {
  return new Hono<AppEnv>().post(
    R.studentData.pattern,
    mw.signedIn,
    bodyLimit({ maxSize: MAX_BODY, onError: tooLarge }),
    async (c) => {
      c.header('Cache-Control', 'no-store');
      const name = c.req.param('name');
      if (!isStudentRows(name) && !isStudentFunction(name)) {
        return c.json(apiError('not_found', 'No existe esa ruta.'), 404);
      }
      const sync = CardSync.safeParse(c.req.header(CARD_SYNC_HEADER));
      const caller = { token: c.get('token'), ...(sync.success ? { cardSync: sync.data } : {}) };
      const args: unknown = await c.req.json().catch(() => null);
      const answer = await asked(deps.studentData, caller, name, args);
      if (!answer) {
        return c.json(apiError('invalid_data_request', 'Ese pedido no se entiende.'), 400);
      }
      if (answer.ok) return c.body(answer.body, 200, JSON_TYPE);
      const code = answer.status >= 500 ? 'data_unavailable' : 'data_refused';
      return c.json({ ...apiError(code, answer.error.message), ...answer.error }, answer.status);
    },
  );
}
