// A release's label: new, a warning, or neutral (the site's Badge).
import type { ReactNode } from 'react';
import { Badge as SiteBadge } from '../../../../shared/ui/Badge';

const TONE = { muted: 'neutral', warn: 'warn', new: 'ok' } as const;

export function Badge({
  children,
  tone = 'muted',
}: {
  children: ReactNode;
  tone?: keyof typeof TONE;
}) {
  return <SiteBadge tone={TONE[tone]}>{children}</SiteBadge>;
}
