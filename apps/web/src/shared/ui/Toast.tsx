// The site's short messages at the bottom of the screen: the bubble, the live region that announces it, the one that
// shows a status for a while, and one with an action (Deshacer) that closes by itself after a while.
import { type ReactNode, useEffect, useEffectEvent, useState } from 'react';
import { X } from 'lucide-react';

function Toast({ children }: { children: ReactNode }) {
  return <p className="rounded-lg bg-ink px-4 py-2 text-sm text-bg shadow-soft">{children}</p>;
}

/** Always in the page, so a screen reader announces each message; `low` sits near the bottom edge, `corner` at the bottom-right outside the study card. */
export function LiveToast({
  message,
  low = false,
  corner = false,
}: {
  message: ReactNode;
  low?: boolean;
  corner?: boolean;
}) {
  const layout = corner
    ? 'pointer-events-none fixed bottom-3 right-3 z-40 max-w-[calc(100vw-1.5rem)] pb-[env(safe-area-inset-bottom)] sm:right-4 sm:bottom-4'
    : `pointer-events-none fixed inset-x-0 ${low ? 'bottom-8' : 'bottom-24'} z-40 flex justify-center px-4`;
  return (
    <div aria-live="polite" className={layout}>
      {message ? <Toast>{message}</Toast> : null}
    </div>
  );
}

export function StatusToast({ children }: { children: ReactNode }) {
  return (
    <div
      role="status"
      className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center px-4 pb-[max(1rem,env(safe-area-inset-bottom))]"
    >
      <Toast>{children}</Toast>
    </div>
  );
}

export const ACTION_TOAST_MS = 8000;

/** Waits while the pointer or the focus is on the toast, so it never closes under the hand that is about to use it. */
function useAutoClose(onClose: () => void, active: boolean, message: ReactNode) {
  const [held, setHeld] = useState(false);
  const close = useEffectEvent(onClose);
  useEffect(() => {
    if (!active || held) return;
    const timer = setTimeout(close, ACTION_TOAST_MS);
    return () => clearTimeout(timer);
  }, [active, held, message]);
  return {
    onPointerEnter: () => setHeld(true),
    onPointerLeave: () => setHeld(false),
    onFocus: () => setHeld(true),
    onBlur: () => setHeld(false),
  };
}

/** Over the page, nothing moves; it closes by itself after a few seconds, or stays until closed when it is a failure. */
export function ActionToast({
  children,
  action,
  onAction,
  closeLabel,
  onClose,
  stays = false,
}: {
  children: ReactNode;
  action: string;
  onAction: () => void;
  closeLabel: string;
  onClose: () => void;
  stays?: boolean;
}) {
  const hold = useAutoClose(onClose, !stays, children);
  return (
    <div
      role="status"
      className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center px-4 pb-[max(1rem,env(safe-area-inset-bottom))]"
    >
      <div
        {...hold}
        className="pointer-events-auto flex max-w-full items-center gap-3 rounded-lg bg-ink py-1.5 pr-1.5 pl-4 text-sm text-bg shadow-soft"
      >
        <span className="min-w-0">{children}</span>
        <button
          type="button"
          onClick={onAction}
          className="flex-none rounded px-2 py-1 font-semibold underline hover:bg-bg/15"
        >
          {action}
        </button>
        <button
          type="button"
          onClick={onClose}
          aria-label={closeLabel}
          className="flex size-8 flex-none items-center justify-center rounded hover:bg-bg/15"
        >
          <X className="size-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
