// Rule qv/unit-in-memory: a unit test (`X.test.ts`) uses only memory. One that needs the disk, a process, a server or a
// database is an integration test and says so in its name (`X.integration.test.ts`).
import path from 'node:path';

const OUTSIDE = new Set(
  [
    'child_process',
    'dgram',
    'fs',
    'fs/promises',
    'http',
    'http2',
    'https',
    'net',
    'os',
    'tls',
    'worker_threads',
  ].flatMap((name) => [name, `node:${name}`]),
);

const isOutside = (/** @type {string} */ source) =>
  OUTSIDE.has(source) || source === 'pg' || /pglite/i.test(source);

/** @type {import('eslint').Rule.RuleModule} */
export const unitInMemory = {
  meta: {
    type: 'problem',
    docs: { description: 'A unit test uses only memory.' },
    schema: [],
    messages: {
      outside:
        'A unit test uses only memory, and «{{source}}» is outside it: pass the test what it needs, or name it for what it is (.integration).',
    },
  },
  create(context) {
    if (!/^[^.]+\.test\.tsx?$/.test(path.basename(context.filename))) return {};
    /** @param {any} node */
    const check = (node) => {
      const source = node.source.value;
      if (node.importKind === 'type' || typeof source !== 'string' || !isOutside(source)) return;
      context.report({ node, messageId: 'outside', data: { source } });
    };
    return { ImportDeclaration: check, ImportExpression: check };
  },
};
