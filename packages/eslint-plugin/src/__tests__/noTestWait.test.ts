// The rule against waiting for some milliseconds in a test, and against measuring how long something takes.
import { noTestWait } from '../noTestWait.js';
import { code } from './ruleTester';

const wait = [{ messageId: 'wait' }];
const measure = [{ messageId: 'measure' }];

code.run('qv/no-test-wait', noTestWait, {
  valid: [
    'await vi.advanceTimersByTimeAsync(50);',
    'await nextTurn();',
    'await new Promise((resolve) => server.close(resolve));',
    'await new Promise((resolve) => { button.onclick = () => setTimeout(resolve, 5); });',
    // A double that answers late, under a fake clock, gives a value.
    'const slow = () => new Promise((resolve) => setTimeout(() => resolve(1), 5));',
    'setTimeout(resolve, 5);',
    'function f(resolve) { setTimeout(resolve, 5); }',
    'const at = Date.now();',
    'other.now();',
    'new Promise(() => setTimeout());',
  ],
  invalid: [
    { code: 'await new Promise((r) => setTimeout(r, 50));', errors: wait },
    { code: 'await new Promise((r) => { setTimeout(r); });', errors: wait },
    { code: 'await new Promise(function (r) { window.setTimeout(r, 0); });', errors: wait },
    { code: 'const start = performance.now();', errors: measure },
    { code: 'const { user } = process.threadCpuUsage();', errors: measure },
  ],
});
