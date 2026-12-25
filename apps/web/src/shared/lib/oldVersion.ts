// A page opened before a new version was published asks for parts that are no longer there: it loads again by itself,
// once.
import { storageKeys } from './storage';

/** Another failure this soon after is not an old version: the notice stays. */
const AGAIN_AFTER_MS = 60_000;

/** Vite gives each failed import here, with the very error that is thrown after. */
const failedImports = new WeakSet();
window.addEventListener('vite:preloadError', (event) => {
  failedImports.add(event.payload);
});

/** Asks as the browser does before leaving: whoever holds something not saved yet answers no. */
const nothingToLose = () => window.dispatchEvent(new Event('beforeunload', { cancelable: true }));

/** Whether the page that crashed with `error` may be loaded again without asking. */
export function mayReload(error: unknown, now = Date.now()): boolean {
  if (!(error instanceof Error) || !failedImports.has(error)) return false;
  // Without a connection every import fails, and so would the page.
  if (!navigator.onLine || !nothingToLose()) return false;
  try {
    return now - Number(sessionStorage.getItem(storageKeys.reloadedAt)) > AGAIN_AFTER_MS;
  } catch {
    return false;
  }
}

export function reloadOnce(now = Date.now()) {
  sessionStorage.setItem(storageKeys.reloadedAt, String(now));
  window.location.reload();
}
