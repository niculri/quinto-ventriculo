// The site's one label: a pill that says something and is not touched (a state, a count, «Pronto»). What is touched
// is a chip (chipClass) or a button.
import type { HTMLAttributes, ReactNode } from 'react';

export type BadgeTone = 'neutral' | 'brand' | 'warn' | 'danger' | 'ok';

const TONES: Record<BadgeTone, string> = {
  neutral: 'bg-surface-2 text-muted',
  brand: 'bg-brand-soft text-brand',
  warn: 'bg-warn-soft text-warn',
  danger: 'bg-danger/10 text-danger',
  ok: 'bg-state-review/12 text-state-review',
};

const SIZES = {
  sm: 'h-5 px-2 text-xs',
  md: 'h-6 px-2.5 text-meta',
};

export function badgeClass(tone: BadgeTone = 'neutral', size: keyof typeof SIZES = 'sm'): string {
  return `inline-flex flex-none items-center gap-1 rounded-full font-medium whitespace-nowrap tabular-nums ${SIZES[size]} ${TONES[tone]}`;
}

export function Badge({
  tone = 'neutral',
  size = 'sm',
  className = '',
  children,
  ...rest
}: {
  tone?: BadgeTone;
  size?: keyof typeof SIZES;
  children: ReactNode;
} & HTMLAttributes<HTMLSpanElement>) {
  return (
    <span className={`${badgeClass(tone, size)} ${className}`} {...rest}>
      {children}
    </span>
  );
}
