// Anonymous usage counts: opens of notes, decks and tests, completed searches, and B12 clicks, funnels and friction;
// never who, nor what was searched. Fire and forget: a failure does nothing, so counting never gets in the way.
import { useEffect, useRef } from 'react';
import type {
  FrictionKind,
  FunnelStep,
  SearchContext,
  TrackedClick,
  UsageOpenRequest,
} from '@qv/schema';
import { useApi } from '../../../shared/hooks/useApi';
import type { ApiClient } from '../../../shared/lib/api';
import { routeTemplate } from '../model/routeTemplate';

const SAME_OPEN_MS = 10 * 60_000;
const SAME_FRICTION_MS = 60_000;

const lastOpen = new Map<string, number>();
const lastFriction = new Map<string, number>();

const saveDataOn = (): boolean =>
  Boolean((navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData);

// Only the page that opens the piece calls this, not pages that merely read the same note, deck or test.
export function useCountOpen(kind: 'note' | 'deck' | 'quiz', id: string | null) {
  const api = useApi();
  const sentRef = useRef<string | null>(null);
  useEffect(() => {
    if (!id) return;
    const key = `${kind}:${id}`;
    if (sentRef.current === key) return;
    sentRef.current = key;
    const now = Date.now();
    const at = lastOpen.get(key);
    if (at !== undefined && now - at < SAME_OPEN_MS) return;
    lastOpen.set(key, now);
    send(api, { kind, id });
  }, [api, kind, id]);
}

let lastSearch: { text: string; at: number } | null = null;
const SAME_SEARCH_MS = SAME_OPEN_MS;

export function countSearch(api: ApiClient, text: string, from: SearchContext) {
  const t = text.trim().toLowerCase().replace(/\s+/g, ' ');
  if (t.length < 2) return;
  const now = Date.now();
  if (lastSearch?.text === t && now - lastSearch.at < SAME_SEARCH_MS) return;
  lastSearch = { text: t, at: now };
  send(api, { kind: 'search', from });
}

export function countClick(api: ApiClient, action: TrackedClick) {
  if (saveDataOn()) return;
  send(api, { kind: 'click', action });
}

export function countFunnel(api: ApiClient, step: FunnelStep) {
  if (saveDataOn()) return;
  send(api, { kind: 'funnel', step });
}

export function countFriction(api: ApiClient, issue: FrictionKind, pathname: string) {
  if (saveDataOn()) return;
  const page = routeTemplate(pathname);
  const key = `${issue}:${page}`;
  const now = Date.now();
  const at = lastFriction.get(key);
  if (at !== undefined && now - at < SAME_FRICTION_MS) return;
  lastFriction.set(key, now);
  send(api, { kind: 'friction', issue, page });
}

export function forgetLastSearch() {
  lastSearch = null;
  lastOpen.clear();
  lastFriction.clear();
}

function send(api: ApiClient, body: UsageOpenRequest) {
  try {
    void api.usageOpen(body).catch(() => undefined);
  } catch {
    // ignored
  }
}
