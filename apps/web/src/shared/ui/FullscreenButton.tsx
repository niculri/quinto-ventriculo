// A ghost icon button that toggles fullscreen mode and blurs itself so keyboard shortcuts keep working.
import { Maximize2, Minimize2 } from 'lucide-react';
import { button, fingerArea } from './styles';
import { fullscreenButtonStrings as s } from './strings/FullscreenButton.strings';

export function FullscreenButton({
  fullscreen,
  onToggle,
  className = '',
}: {
  fullscreen: boolean;
  onToggle: () => void;
  className?: string;
}) {
  const label = fullscreen ? s.exit : s.enter;
  const title = fullscreen ? s.exitTitle('F') : s.enterTitle('F');
  return (
    <button
      type="button"
      onClick={(e) => {
        onToggle();
        e.currentTarget.blur();
      }}
      className={`${button.base} ${button.ghost} ${fingerArea} ${className}`.trim()}
      aria-label={label}
      aria-pressed={fullscreen}
      title={title}
    >
      {fullscreen ? (
        <Minimize2 className="size-5 sm:size-4" aria-hidden="true" />
      ) : (
        <Maximize2 className="size-5 sm:size-4" aria-hidden="true" />
      )}
    </button>
  );
}
