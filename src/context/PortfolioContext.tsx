import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { BASE_PORTFOLIO_VALUE } from '../data/portfolio';

interface PortfolioContextValue {
  /** Portfolio value used for every monetary risk measure. */
  totalValue: number;
  /** Base value of the simulated series (used to rescale charts). */
  baseValue: number;
  scale: number;
  setTotalValue: (value: number) => void;
  reset: () => void;
}

const PortfolioContext = createContext<PortfolioContextValue | null>(null);

const MIN_VALUE = 10_000;
const MAX_VALUE = 1_000_000_000;
const STORAGE_KEY = 'riskwise.portfolio-value';

/** Read the last amount the user entered, falling back to the reference value. */
function readStoredValue(): number {
  try {
    const stored = Number(window.localStorage.getItem(STORAGE_KEY));
    if (Number.isFinite(stored) && stored >= MIN_VALUE && stored <= MAX_VALUE) return stored;
  } catch {
    // Private mode / disabled storage: use the reference value.
  }
  return BASE_PORTFOLIO_VALUE;
}

export function PortfolioProvider({ children }: { children: ReactNode }) {
  const [totalValue, setValue] = useState<number>(readStoredValue);

  const setTotalValue = useCallback((value: number) => {
    if (!Number.isFinite(value)) return;
    setValue(Math.min(MAX_VALUE, Math.max(MIN_VALUE, value)));
  }, []);

  const reset = useCallback(() => setValue(BASE_PORTFOLIO_VALUE), []);

  // Persist the amount so a page reload keeps the user's portfolio size.
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, String(totalValue));
    } catch {
      // Storage is optional: the in-memory value still works.
    }
  }, [totalValue]);

  const contextValue = useMemo(
    () => ({
      totalValue,
      baseValue: BASE_PORTFOLIO_VALUE,
      scale: totalValue / BASE_PORTFOLIO_VALUE,
      setTotalValue,
      reset,
    }),
    [totalValue, setTotalValue, reset],
  );

  return <PortfolioContext.Provider value={contextValue}>{children}</PortfolioContext.Provider>;
}

export function usePortfolio(): PortfolioContextValue {
  const context = useContext(PortfolioContext);
  if (!context) {
    throw new Error('usePortfolio must be used inside a PortfolioProvider');
  }
  return context;
}
