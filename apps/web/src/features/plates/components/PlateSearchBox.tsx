// The search box of «Atlas anatomía»: it searches when Enter is pressed (or the button), not while one types.
import { Search } from 'lucide-react';
import type { ReactNode } from 'react';
import { plateSearchBoxStrings as s } from './strings/PlateSearchBox.strings';

export function PlateSearchBox({
  text,
  onText,
  onSearch,
  big,
  children,
}: {
  text: string;
  onText: (text: string) => void;
  onSearch: (text: string) => void;
  /** Alone in the middle of the page, before the first search. */
  big: boolean;
  children?: ReactNode;
}) {
  return (
    <form
      role="search"
      onSubmit={(e) => {
        e.preventDefault();
        onSearch(text);
      }}
      className="relative w-full"
    >
      <Search
        className={`pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-muted ${big ? 'size-5' : 'size-4.5'}`}
        aria-hidden="true"
      />
      <input
        type="search"
        autoFocus
        autoComplete="off"
        enterKeyHint="search"
        value={text}
        onChange={(e) => onText(e.target.value)}
        placeholder={s.placeholder}
        aria-label={s.label}
        className={`w-full rounded-full border border-border bg-surface pr-24 pl-11 outline-none focus:border-brand focus-visible:outline-none ${
          big ? 'h-14 text-base shadow-float' : 'h-12 text-base'
        }`}
      />
      <button
        type="submit"
        className="absolute top-1/2 right-1.5 -translate-y-1/2 rounded-full bg-brand px-4 py-2 text-sm font-medium text-on-brand hover:bg-brand-2"
      >
        {s.submit}
      </button>
      {children}
    </form>
  );
}
