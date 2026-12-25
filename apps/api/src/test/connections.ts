// PGlite as a `pg` pool of one connection, for the adapters that ask the database directly.
import type { PGlite } from '@qv/db/testing';
import type { Connections } from '../adapters/postgres/call';

export function connectionsTo(db: PGlite) {
  const sent: string[] = [];
  const released: (boolean | undefined)[] = [];
  let turn = Promise.resolve();
  const connections: Connections = {
    async connect() {
      const before = turn;
      let done: () => void = () => undefined;
      turn = new Promise((resolve) => {
        done = resolve;
      });
      await before;
      return {
        query(text, values) {
          sent.push(text);
          // (as `pg` does: the server reads each value as the type it needs)
          return db.query(text, values);
        },
        release(broken) {
          released.push(broken);
          done();
        },
      };
    },
  };
  return { connections, sent, released };
}
