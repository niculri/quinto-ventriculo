// How many questions a round takes, which of the chosen ones, and the time for each one.
import { COUNT_CHOICES, ONLY_CHOICES, SECONDS_CHOICES } from '@qv/quiz';
import type { Only, Preferences } from '@qv/quiz';
import { Select } from '../../../shared/ui/Select';
import { roundOptionsStrings as s } from './strings/RoundOptions.strings';

const COUNTS = COUNT_CHOICES.map((n) => ({ value: String(n), label: n ? String(n) : s.all }));
const ONLY = ONLY_CHOICES.map((value) => ({ value, label: s.onlyChoice[value] }));
const SECONDS = SECONDS_CHOICES.map((n) => ({
  value: String(n),
  label: n ? s.secondsN(n) : s.noTime,
}));

export function RoundOptions({
  preferences: p,
  onChoose,
}: {
  preferences: Preferences;
  onChoose: (p: Preferences) => void;
}) {
  return (
    // The middle one is wider: «Las que fallé la última vez» fits whole.
    <div className="mt-6 grid gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)_minmax(0,1fr)]">
      <div className="grid gap-1.5 text-sm font-medium">
        <span aria-hidden="true">{s.count}</span>
        <Select
          label={s.count}
          value={String(p.count)}
          options={COUNTS}
          onChange={(v) => onChoose({ ...p, count: Number(v) })}
        />
      </div>
      <div className="grid gap-1.5 text-sm font-medium">
        <span aria-hidden="true">{s.only}</span>
        <Select<Only>
          label={s.only}
          value={p.only}
          options={ONLY}
          onChange={(only) => onChoose({ ...p, only })}
        />
      </div>
      <div className="grid gap-1.5 text-sm font-medium">
        <span aria-hidden="true">{s.seconds}</span>
        <Select
          label={s.seconds}
          value={String(p.seconds)}
          options={SECONDS}
          onChange={(v) => onChoose({ ...p, seconds: Number(v) })}
        />
      </div>
    </div>
  );
}
