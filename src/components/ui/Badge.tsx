import type { ReactNode } from 'react';
import { cn } from '../../lib/utils';

type BadgeTone = 'brand' | 'teal' | 'amber' | 'rose' | 'slate' | 'emerald' | 'navy';

const TONES: Record<BadgeTone, string> = {
  brand: 'bg-brand-50 text-brand-700 ring-brand-200/70',
  teal: 'bg-teal-50 text-teal-700 ring-teal-200/70',
  amber: 'bg-amber-50 text-amber-700 ring-amber-200/70',
  rose: 'bg-rose-50 text-rose-700 ring-rose-200/70',
  slate: 'bg-slate-100 text-slate-600 ring-slate-200/70',
  emerald: 'bg-emerald-50 text-emerald-700 ring-emerald-200/70',
  navy: 'bg-navy-900 text-white ring-navy-800',
};

export function Badge({
  children,
  tone = 'slate',
  className,
  dot = false,
}: {
  children: ReactNode;
  tone?: BadgeTone;
  className?: string;
  dot?: boolean;
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1 ring-inset',
        TONES[tone],
        className,
      )}
    >
      {dot ? <span className="h-1.5 w-1.5 rounded-full bg-current" /> : null}
      {children}
    </span>
  );
}
