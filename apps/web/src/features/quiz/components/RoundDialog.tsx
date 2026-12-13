// «¿Reiniciar la ronda?» and «¿Terminar la ronda?»: the action takes the focus, which Tab keeps on the two buttons;
// Escape, «Cancelar» or a click outside close it.
import { useEffect, useId, useRef } from 'react';
import { button } from '../../../shared/ui/styles';
import { roundDialogStrings as s } from './strings/RoundDialog.strings';

export function RoundDialog({
  kind,
  text,
  onConfirm,
  onCancel,
}: {
  kind: 'restart' | 'finish';
  text: string;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const id = useId();
  const yesRef = useRef<HTMLButtonElement>(null);
  const noRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    yesRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onCancel();
      } else if (e.key === 'Tab') {
        e.preventDefault();
        (document.activeElement === yesRef.current ? noRef : yesRef).current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onCancel]);
  return (
    <div className="quiz-dlg-velo" onClick={(e) => e.target === e.currentTarget && onCancel()}>
      <div
        className="dlg"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={`${id}-title`}
        aria-describedby={`${id}-text`}
      >
        <h2 id={`${id}-title`}>{s[kind].title}</h2>
        <p id={`${id}-text`}>{text}</p>
        <div className="acciones">
          <button
            ref={yesRef}
            type="button"
            className={`${button.base} ${button.primary}`}
            onClick={onConfirm}
          >
            {s[kind].yes}
          </button>
          <button
            ref={noRef}
            type="button"
            className={`${button.base} ${button.secondary}`}
            onClick={onCancel}
          >
            {s.cancel}
          </button>
        </div>
      </div>
    </div>
  );
}
