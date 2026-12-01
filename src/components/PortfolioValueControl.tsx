import { useEffect, useState } from 'react';
import { Check, RotateCcw, Wallet } from 'lucide-react';
import { usePortfolio } from '../context/PortfolioContext';
import { BASE_PORTFOLIO_VALUE } from '../data/portfolio';
import { formatMAD } from '../lib/format';
import { cn } from '../lib/utils';

/**
 * Compact editor for the portfolio value. Every amount-based risk measure
 * (VaR, ES, stress losses) is derived from this single input.
 */
export function PortfolioValueControl({ className }: { className?: string }) {
  const { totalValue, setTotalValue, reset } = usePortfolio();
  const [draft, setDraft] = useState(String(totalValue));
  const [saved, setSaved] = useState(false);
  // True once the user has typed: only then do we switch to the raw digit view,
  // because changing the displayed string on focus would reset the caret.
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    setDraft(String(totalValue));
  }, [totalValue]);

  const commit = () => {
    const parsed = Number(draft.replace(/[^0-9.]/g, ''));
    if (Number.isFinite(parsed) && parsed >= 10_000) {
      setTotalValue(parsed);
      setSaved(true);
      window.setTimeout(() => setSaved(false), 1400);
    } else {
      setDraft(String(totalValue));
    }
  };

  return (
    <div className={cn('flex flex-col gap-1 print-hide', className)}>
      <div className="flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 shadow-sm transition focus-within:border-brand-500 focus-within:ring-4 focus-within:ring-brand-500/10">
        <Wallet size={14} className="shrink-0 text-slate-400" />
        <span className="text-[10px] font-bold uppercase tracking-wide text-slate-400">MAD</span>
        <input
          aria-label="Portfolio value in MAD"
          inputMode="numeric"
          // While typing we show the raw digits: reformatting on every keystroke
          // would move the caret and corrupt the value. Thousands separators are
          // restored as soon as the field loses focus.
          value={dirty ? draft : totalValue.toLocaleString('en-US')}
          onChange={(event) => {
            setDraft(event.target.value.replace(/[^0-9]/g, ''));
            setDirty(true);
          }}
          onFocus={() => setDraft(String(totalValue))}
          onBlur={() => {
            setDirty(false);
            commit();
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter') event.currentTarget.blur();
          }}
          className="w-[104px] bg-transparent text-sm font-semibold tabular-nums text-ink-900 outline-none"
        />
        <button
          type="button"
          onClick={reset}
          title={`Reset to ${formatMAD(BASE_PORTFOLIO_VALUE)}`}
          className="grid h-6 w-6 place-items-center rounded-md text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
        >
          <RotateCcw size={12} />
        </button>
        <span
          className={cn(
            'grid h-6 w-6 place-items-center rounded-md text-emerald-600 transition-opacity',
            saved ? 'opacity-100' : 'opacity-0',
          )}
        >
          <Check size={13} />
        </span>
      </div>
      <p className="pl-1 text-[10px] text-slate-400">Portfolio value — applies to all calculations</p>
    </div>
  );
}
