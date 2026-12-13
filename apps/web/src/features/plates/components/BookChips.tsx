// The filters by book: a chip for each book that names the search (or that is kept), with how many plates name it there,
// the similar ones aside; a book with only similar ones says how many.
import { bookChipsStrings as s } from './strings/BookChips.strings';
import { chip } from '../../../shared/ui/styles';

export interface BookCount {
  id: string;
  label: string;
  count: number;
  similar: number;
}

export function BookChips({
  books,
  selected,
  onToggle,
}: {
  books: BookCount[];
  selected: readonly string[];
  onToggle: (id: string) => void;
}) {
  const shown = books.filter((b) => b.count > 0 || b.similar > 0 || selected.includes(b.id));
  return (
    <div role="group" aria-label={s.books} className="mt-3.5 mb-1.5 flex min-h-8 flex-wrap gap-2">
      {shown.map((b) => {
        const on = selected.includes(b.id);
        const onlySimilar = b.count === 0 && b.similar > 0;
        return (
          <button
            key={b.id}
            type="button"
            aria-pressed={on}
            aria-label={onlySimilar ? s.similar(b.label, b.similar) : s.count(b.label, b.count)}
            onClick={() => onToggle(b.id)}
            className={`${chip.base} ${on ? chip.on : chip.off}`}
          >
            {b.label}
            <span className="opacity-70 tabular-nums">
              {onlySimilar ? s.similarShort(b.similar) : b.count}
            </span>
          </button>
        );
      })}
    </div>
  );
}
