// «Mostrar destacados» (key D) and «Mostrar nombres agregados» (key N); the second is off while the first is.
import { useId } from 'react';
import { Switch } from '../../../shared/ui/Switch';
import type { PlateViewState } from '../hooks/usePlateView';
import { viewSwitchesStrings as s } from './strings/ViewSwitches.strings';

export function ViewSwitches({
  state,
  column = false,
}: {
  state: PlateViewState;
  column?: boolean;
}) {
  const id = useId();
  const { view } = state;
  return (
    <div
      className={`flex gap-x-7 gap-y-3 text-[0.88rem] ${column ? 'flex-col items-start' : 'flex-wrap items-center'}`}
    >
      <label
        htmlFor={`${id}-h`}
        title={s.highlightKey}
        className="flex cursor-pointer items-center gap-2.5"
      >
        <Switch
          id={`${id}-h`}
          label={s.highlight}
          checked={view.highlight}
          onChange={state.setHighlight}
        />
        {s.highlight}
      </label>
      <label
        htmlFor={`${id}-n`}
        title={s.namesKey}
        className={`flex items-center gap-2.5 ${view.highlight ? 'cursor-pointer' : 'opacity-50'}`}
      >
        <Switch
          id={`${id}-n`}
          label={s.names}
          checked={view.names}
          disabled={!view.highlight}
          onChange={state.setNames}
        />
        {s.names}
      </label>
    </div>
  );
}
