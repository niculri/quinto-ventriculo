// A route's page, loaded on its first visit: the module and the page it exports.
import type { ComponentType } from 'react';

export const page =
  <M>(load: () => Promise<M>, pick: (module: M) => ComponentType) =>
  async () => ({ Component: pick(await load()) });
