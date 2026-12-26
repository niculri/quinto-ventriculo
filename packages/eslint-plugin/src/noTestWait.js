// Rule qv/no-test-wait: a test waits for what it looks at, never for some milliseconds, and does not measure time:
// both depend on how busy the computer is.

const isPromise = (/** @type {any} */ node) =>
  node?.type === 'NewExpression' && node.callee.name === 'Promise';

/** The function of `new Promise(…)` that `node` is in, without crossing another function. */
function executorOf(/** @type {any} */ node) {
  let n = node.parent;
  while (n && !/Function/.test(n.type)) n = n.parent;
  return n && isPromise(n.parent) ? n : null;
}

const calls = (/** @type {any} */ node, /** @type {string} */ name) =>
  node.callee.type === 'MemberExpression'
    ? node.callee.property.name === name
    : node.callee.name === name;

const CLOCKS = new Set([
  'performance.now',
  'process.hrtime',
  'process.threadCpuUsage',
  'process.cpuUsage',
]);

/** @type {import('eslint').Rule.RuleModule} */
export const noTestWait = {
  meta: {
    type: 'problem',
    docs: { description: 'A test neither waits for a time nor measures one.' },
    schema: [],
    messages: {
      wait: 'A test does not wait for a time: wait for what it looks at (findBy…, waitFor), move a fake clock (vi.advanceTimersByTimeAsync), or let what is queued run (nextTurn of @qv/test-setup/wait).',
      measure:
        'A test does not measure time, which changes with the computer: count the work (queries, rows, reads).',
    },
  },
  create(context) {
    return {
      CallExpression(node) {
        if (calls(node, 'setTimeout')) {
          const resolve = executorOf(node)?.params[0]?.name;
          const first = /** @type {any} */ (node.arguments[0]);
          if (resolve && first?.name === resolve) context.report({ node, messageId: 'wait' });
        }
      },
      MemberExpression(node) {
        const { object, property } = /** @type {any} */ (node);
        if (CLOCKS.has(`${object.name}.${property.name}`)) {
          context.report({ node, messageId: 'measure' });
        }
      },
    };
  },
};
