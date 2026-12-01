import type { LucideIcon } from 'lucide-react';
import { TrendingDown, TrendingUp } from 'lucide-react';
import { cn } from '../../lib/utils';

type Accent = 'blue' | 'teal' | 'amber' | 'rose' | 'navy';

const ACCENTS: Record<Accent, { icon: string; bar: string }> = {
  blue: { icon: 'bg-brand-50 text-brand-600', bar: 'bg-brand-500' },
  teal: { icon: 'bg-teal-50 text-teal-600', bar: 'bg-teal-500' },
  amber: { icon: 'bg-amber-50 text-amber-600', bar: 'bg-amber-500' },
  rose: { icon: 'bg-rose-50 text-rose-600', bar: 'bg-rose-500' },
  navy: { icon: 'bg-slate-100 text-navy-800', bar: 'bg-navy-800' },
};

interface StatCardProps {
  label: string;
  value: string;
  subtitle?: string;
  icon: LucideIcon;
  accent?: Accent;
  trend?: number;
  trendLabel?: string;
  footer?: string;
  className?: string;
}

/**
 * Key indicator card used on the dashboard and on the analysis pages.
 * `trend` is expressed in percent points (positive = improvement/gain).
 */
export function StatCard({
  label,
  value,
  subtitle,
  icon: Icon,
  accent = 'blue',
  trend,
  trendLabel,
  footer,
  className,
}: StatCardProps) {
  const palette = ACCENTS[accent];
  const hasTrend = typeof trend === 'number' && Number.isFinite(trend);
  const positive = hasTrend && trend >= 0;
  const TrendIcon = positive ? TrendingUp : TrendingDown;

  return (
    <div
      className={cn(
        'group relative overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-5 shadow-card transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lifted',
        className,
      )}
    >
      <span className={cn('absolute inset-x-0 top-0 h-0.5 opacity-70', palette.bar)} />
      <div className="flex items-start justify-between gap-3">
        <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">
          {label}
        </p>
        <span className={cn('grid h-9 w-9 shrink-0 place-items-center rounded-xl', palette.icon)}>
          <Icon size={17} strokeWidth={2} />
        </span>
      </div>

      <p className="mt-3 text-[26px] font-bold leading-tight tracking-tight text-ink-900">
        {value}
      </p>

      <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
        {hasTrend ? (
          <span
            className={cn(
              'inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 font-semibold',
              positive ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-600',
            )}
          >
            <TrendIcon size={12} />
            {Math.abs(trend).toFixed(2)}%
          </span>
        ) : null}
        {trendLabel ? <span className="text-slate-500">{trendLabel}</span> : null}
        {subtitle ? <span className="text-slate-500">{subtitle}</span> : null}
      </div>

      {footer ? (
        <p className="mt-3 border-t border-dashed border-slate-100 pt-2 text-[11px] text-slate-400">
          {footer}
        </p>
      ) : null}
    </div>
  );
}
