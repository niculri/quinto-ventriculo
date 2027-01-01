// Popover button in StudyTopBar to enable/configure the optional auto-reveal countdown (D9).
import { useEffect, useRef, useState } from 'react';
import { Timer } from 'lucide-react';
import { button, fingerArea } from '../../../shared/ui/styles';
import { AUTO_REVEAL_OPTIONS } from '../hooks/useAutoReveal';
import type { AutoRevealSeconds } from '../hooks/useAutoReveal';
import { autoRevealPopoverStrings as s } from './strings/AutoRevealPopover.strings';

export function AutoRevealPopover({
  seconds,
  onChange,
}: {
  seconds: AutoRevealSeconds;
  onChange: (next: AutoRevealSeconds) => void;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const onPointer = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', onPointer);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerdown', onPointer);
    };
  }, [open]);

  const active = seconds > 0;
  const label = active ? s.buttonActive(seconds) : s.buttonLabel;
  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={label}
        title={label}
        className={`${button.base} ${button.ghost} ${fingerArea} !px-2 ${active ? 'text-brand' : 'text-muted'}`}
      >
        <Timer className="size-4" aria-hidden="true" />
        {active ? (
          <span className="text-xs font-semibold tabular-nums">{s.seconds(seconds)}</span>
        ) : null}
      </button>
      {open ? (
        <div
          role="dialog"
          aria-label={s.title}
          className="absolute right-0 z-30 mt-2 w-60 rounded-xl border border-border bg-surface p-3 shadow-lg"
        >
          <p className="text-xs font-semibold text-ink">{s.title}</p>
          <p className="mt-1 text-xs leading-snug text-muted">{s.description}</p>
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {AUTO_REVEAL_OPTIONS.map((opt) => {
              const selected = opt === seconds;
              return (
                <button
                  key={opt}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => {
                    onChange(opt);
                    setOpen(false);
                  }}
                  className={`rounded-md border px-2.5 py-1 text-xs font-medium transition ${
                    selected
                      ? 'border-brand bg-brand-soft text-brand'
                      : 'border-border bg-bg text-ink hover:border-border-strong'
                  }`}
                >
                  {opt === 0 ? s.off : s.seconds(opt)}
                </button>
              );
            })}
          </div>
        </div>
      ) : null}
    </div>
  );
}
