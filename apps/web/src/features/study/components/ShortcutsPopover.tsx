// A keyboard-icon button that toggles a floating card with Anki's shortcuts (opened by click or «?», closed on Esc or outside click).
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { Keyboard } from 'lucide-react';
import { button, fingerArea } from '../../../shared/ui/styles';
import { keyOrigin, typedInto } from '../hooks/keyOrigin';
import { shortcutsPopoverStrings as s } from './strings/ShortcutsPopover.strings';
import type { ShortcutItem } from './strings/ShortcutsPopover.strings';

function studyShortcuts(full: boolean, fourButtons: boolean): ShortcutItem[] {
  const answers: ShortcutItem[] = fourButtons
    ? [s.again, s.hard, s.goodFour, s.easy]
    : [s.again, s.goodTwo];
  const hide: ShortcutItem[] = full
    ? [s.buryCardFull, s.buryNote, s.suspendCardFull, s.suspendNote, s.flags()]
    : [s.buryCardSimple, s.suspendCardSimple];
  return [s.showAnswer, ...answers, s.undo(), s.redo(), ...hide, s.fullscreen, s.help];
}

function reviewShortcuts(): ShortcutItem[] {
  return [s.showAnswer, s.again, s.goodTwo, s.help];
}

export function ShortcutsPopover({
  mode,
  full = false,
  fourButtons = false,
}: {
  mode: 'study' | 'review';
  full?: boolean;
  fourButtons?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);

  const onKey = useEffectEvent((e: KeyboardEvent) => {
    if (e.key === 'Escape' && open) {
      e.preventDefault();
      setOpen(false);
      return;
    }
    if (e.key !== '?' || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
    if (typedInto(keyOrigin(e))) return;
    e.preventDefault();
    setOpen((v) => !v);
  });

  useEffect(() => {
    const listener = (e: KeyboardEvent) => onKey(e);
    window.addEventListener('keydown', listener);
    return () => window.removeEventListener('keydown', listener);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener('pointerdown', onPointerDown);
    return () => window.removeEventListener('pointerdown', onPointerDown);
  }, [open]);

  const items = mode === 'study' ? studyShortcuts(full, fourButtons) : reviewShortcuts();

  return (
    <div ref={boxRef} className="relative">
      <button
        type="button"
        onClick={(e) => {
          setOpen((v) => !v);
          // Focus does not stay here: space and Enter have to keep showing the answer.
          e.currentTarget.blur();
        }}
        className={`${button.base} ${open ? button.secondary : button.ghost} ${fingerArea}`}
        aria-label={s.buttonLabel}
        aria-expanded={open}
        title={s.buttonTitle}
      >
        <Keyboard className="size-5 sm:size-4" aria-hidden="true" />
      </button>
      {open ? (
        <div
          role="region"
          aria-label={s.title}
          className="absolute top-full right-0 z-50 mt-2 w-72 rounded-2xl border border-border bg-surface/95 p-3.5 text-xs shadow-xl backdrop-blur-md"
        >
          <p className="mb-2 font-semibold text-ink">{s.title}</p>
          <dl className="space-y-1.5">
            {items.map(([key, desc]) => (
              <div key={`${key}-${desc}`} className="flex items-center justify-between gap-2">
                <dt className="text-muted">{desc}</dt>
                <dd className="shrink-0 rounded border border-border bg-surface-2 px-1.5 py-0.5 font-mono text-[11px] text-ink">
                  {key}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      ) : null}
    </div>
  );
}
