import type { ReactNode } from 'react';

export const CHART_COLORS = {
  brand: '#2563EB',
  brandLight: '#93BAFD',
  teal: '#14B8A6',
  amber: '#F59E0B',
  rose: '#F43F5E',
  slate: '#94A3B8',
  grid: '#EEF2F7',
};

interface TooltipRow {
  label: string;
  value: ReactNode;
  color?: string;
}

/** Consistent tooltip card used by every Recharts chart. */
export function TooltipCard({
  title,
  rows,
  footer,
}: {
  title: ReactNode;
  rows: TooltipRow[];
  footer?: ReactNode;
}) {
  return (
    <div className="min-w-[180px] rounded-xl border border-slate-200 bg-white/98 px-3.5 py-3 shadow-lifted backdrop-blur">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">{title}</p>
      <div className="mt-2 space-y-1.5">
        {rows.map((row) => (
          <div key={row.label} className="flex items-center justify-between gap-4 text-xs">
            <span className="flex items-center gap-1.5 text-slate-500">
              {row.color ? (
                <span
                  className="h-1.5 w-1.5 rounded-full"
                  style={{ backgroundColor: row.color }}
                />
              ) : null}
              {row.label}
            </span>
            <span className="font-semibold text-ink-900">{row.value}</span>
          </div>
        ))}
      </div>
      {footer ? <div className="mt-2 border-t border-slate-100 pt-1.5 text-[10px] text-slate-400">{footer}</div> : null}
    </div>
  );
}
