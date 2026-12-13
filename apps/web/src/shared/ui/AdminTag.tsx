// What marks, in the admin mode, a page or an element that a student does not see, and why: «Borrador», «Semestre
// oculto» and/or «Ramo apagado».
import type { AdminReason } from '@qv/schema/http';
import { adminTagStrings } from './strings/AdminTag.strings';
import { badgeClass } from './Badge';

/**
 * The tags of a page, on the row of its breadcrumbs (see `Breadcrumbs`): as tall as the row, to the right. On a phone
 * the word is the short one, when there is one, to leave the route its room.
 */
export function AdminTag({ reasons }: { reasons: readonly AdminReason[] }) {
  if (!reasons.length) return null;
  return (
    <span data-admin-tag="" className="flex h-5 flex-none items-center gap-1">
      {reasons.map((r) => (
        <span key={r} className={badgeClass('warn')}>
          {adminTagStrings.adminOnlyShort[r] === adminTagStrings.adminOnly[r] ? (
            adminTagStrings.adminOnly[r]
          ) : (
            <>
              <span className="max-sm:hidden">{adminTagStrings.adminOnly[r]}</span>
              <span className="sm:hidden">{adminTagStrings.adminOnlyShort[r]}</span>
            </>
          )}
        </span>
      ))}
    </span>
  );
}

/** The mark of an element in a list or the menu: the same text, smaller, after its name. */
export function AdminMark({ reasons }: { reasons: readonly AdminReason[] }) {
  if (!reasons.length) return null;
  return (
    <span data-admin-mark="" className="ml-1.5 inline-flex flex-wrap gap-1 align-middle">
      {reasons.map((r) => (
        <span key={r} className={badgeClass('warn')}>
          {adminTagStrings.adminOnly[r]}
        </span>
      ))}
    </span>
  );
}
