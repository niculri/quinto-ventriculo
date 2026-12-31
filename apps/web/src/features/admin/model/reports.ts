// «Reportes» without React: category counts, version proposals, filtering, sorting, and range selection.
import type { ReportCategory, ReportKind } from '@qv/schema';
import type { ReportGroup } from '@qv/schema/user';

export type ReportSort = 'newest' | 'most_reported' | 'oldest';

export interface ReportFilter {
  kind: ReportKind | 'all';
  category: ReportCategory | 'all';
  query: string;
  sort: ReportSort;
}

export const INITIAL_REPORT_FILTER: ReportFilter = {
  kind: 'all',
  category: 'all',
  query: '',
  sort: 'newest',
};

/** Stable identifier for a report group in selection sets and list keys. */
export const groupKey = (group: ReportGroup): string =>
  `${group.resolution?.id ?? ''}|${group.kind}|${group.targetId}`;

export function categoryCounts(group: ReportGroup): Map<ReportCategory, number> {
  const counts = new Map<ReportCategory, number>();
  for (const r of group.reports) counts.set(r.category, (counts.get(r.category) ?? 0) + 1);
  return counts;
}

export function kindCounts(groups: readonly ReportGroup[]): Record<ReportKind, number> {
  const counts: Record<ReportKind, number> = { card: 0, note: 0, quiz_question: 0 };
  for (const g of groups) counts[g.kind]++;
  return counts;
}

const normalize = (value: string): string =>
  value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();

function matchesQuery(group: ReportGroup, needle: string): boolean {
  if (!needle) return true;
  const haystacks = [
    group.code ?? '',
    group.targetId,
    group.title ?? '',
    ...group.reports.flatMap((r) => [
      r.comment,
      r.location.sectionTitle ?? '',
      r.location.quote?.exact ?? '',
    ]),
  ];
  return haystacks.some((text) => normalize(text).includes(needle));
}

export function filterAndSortGroups(
  groups: readonly ReportGroup[],
  filter: ReportFilter,
): ReportGroup[] {
  const needle = normalize(filter.query.trim());
  const filtered = groups.filter((g) => {
    if (filter.kind !== 'all' && g.kind !== filter.kind) return false;
    if (filter.category !== 'all' && !g.reports.some((r) => r.category === filter.category)) {
      return false;
    }
    return matchesQuery(g, needle);
  });
  return [...filtered].sort((a, b) => {
    if (filter.sort === 'most_reported') {
      return (
        b.reporters - a.reporters ||
        b.reports.length - a.reports.length ||
        b.lastAt.localeCompare(a.lastAt)
      );
    }
    if (filter.sort === 'oldest') return a.firstAt.localeCompare(b.firstAt);
    return b.lastAt.localeCompare(a.lastAt);
  });
}

/** Range of keys between `anchor` and `target` (inclusive) in display order, for Shift+Click selection. */
export function selectRange(
  keys: readonly string[],
  anchor: string | null,
  target: string,
): string[] {
  if (!anchor) return [target];
  const from = keys.indexOf(anchor);
  const to = keys.indexOf(target);
  if (from < 0 || to < 0) return [target];
  const [start, end] = from <= to ? [from, to] : [to, from];
  return keys.slice(start, end + 1);
}

/** The oldest version the reports saw, if it is older than today's; null if there is nothing to say. */
export function changedSince(group: ReportGroup, current: number | null): number | null {
  const seen = group.reports.map((r) => r.version).filter((v): v is number => v !== null);
  if (!current || !seen.length) return null;
  const oldest = Math.min(...seen);
  return current <= oldest ? null : oldest;
}

/**
 * The version that has the fix: today's if it is newer than what they saw (already published); if not, the next one,
 * so whoever saw the error never reads «Corregido» with the version they saw.
 */
export function proposedVersion(group: ReportGroup, current: number | null): string {
  const seen = group.version;
  const v = current && (!seen || current > seen) ? current : seen ? seen + 1 : current;
  return group.kind === 'quiz_question' || !v ? '' : String(v);
}

export const fixedVersionOf = (typed: string) =>
  /^[0-9]{1,6}$/.test(typed.trim()) ? Number(typed.trim()) : null;
