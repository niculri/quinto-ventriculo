// Under the search box, first: the correction, as Google writes it («Mostrando resultados de X · Buscar en cambio Y», or
// «…, tal como lo escribiste · ¿Quisiste decir X?»), then what else the search went by (synonyms or an acronym's names).
import type { PlateSynonyms } from '@qv/schema/plates';
import { searchNoticesStrings as s } from './strings/SearchNotices.strings';

const linkButton =
  'cursor-pointer text-brand underline underline-offset-2 hover:text-brand-2 focus-visible:outline-2 focus-visible:outline-brand';

export function CorrectionNotice({
  typed,
  corrected,
  suggestion,
  onAsTyped,
  onCorrected,
}: {
  typed: string;
  /** What was searched instead of `typed`. */
  corrected: string | null;
  /** While `typed` is searched as typed: what it would have been corrected to. */
  suggestion: string | null;
  onAsTyped: () => void;
  onCorrected: (text: string) => void;
}) {
  const shown = corrected ?? suggestion;
  if (!shown) return null;
  return (
    <p className="mt-3 text-[0.92rem] leading-normal" data-testid="plate-correction">
      {s.showing} «<b className="font-semibold text-brand">{corrected ?? typed}</b>»
      {corrected ? null : s.asTyped}
      <span className="block text-[0.85rem] text-muted">
        {corrected ? s.insteadBefore : s.meantBefore} «
        <button
          type="button"
          className={linkButton}
          onClick={() => (corrected ? onAsTyped() : onCorrected(shown))}
        >
          {corrected ? typed : shown}
        </button>
        »{corrected ? null : s.meantAfter}
      </span>
    </p>
  );
}

export function SynonymsNotice({
  query,
  synonyms,
}: {
  query: string;
  synonyms: PlateSynonyms | null;
}) {
  if (!synonyms?.names.length) return null;
  const acronym = synonyms.kind === 'acronym';
  const last = synonyms.names.length - 1;
  return (
    <p className="mt-2 text-[0.86rem] leading-normal text-muted" data-testid="plate-synonyms">
      {acronym ? s.acronym(query) : s.synonyms(query)}
      {synonyms.names.map((name, i) => (
        <span key={name}>
          {i === 0 ? '' : i === last ? (acronym ? s.or : s.and) : ', '}
          <b className="font-semibold text-ink">{name}</b>
        </span>
      ))}
      .
    </p>
  );
}
