/**
 * Shared domain types for RISKWISE.
 * All monetary values are expressed in MAD (Moroccan dirham) unless stated otherwise.
 */

export type AssetClass =
  | 'Moroccan Equity'
  | 'International Equity'
  | 'Government Bonds'
  | 'Corporate Bonds'
  | 'Commodity'
  | 'Cash';

export interface Asset {
  id: string;
  name: string;
  ticker: string;
  assetClass: AssetClass;
  /** Share of the portfolio, expressed as a decimal (e.g. 0.17 = 17%). */
  weight: number;
  /** Annualised volatility of the asset, decimal. */
  annualVolatility: number;
  /** Sensitivity to the market factor (used to generate correlated simulated returns). */
  beta: number;
  /** Modified duration — only relevant for fixed-income instruments. */
  modifiedDuration?: number;
  /** Convexity — only relevant for fixed-income instruments. */
  convexity?: number;
  /** Presentation colour used consistently across charts. */
  color: string;
}

export type ConfidenceLevel = 0.9 | 0.95 | 0.99;
export type InvestmentHorizon = 1 | 10;
export type VarMethod = 'historical' | 'parametric' | 'monteCarlo';

export interface VaRResult {
  method: VarMethod;
  methodLabel: string;
  confidence: ConfidenceLevel;
  horizon: InvestmentHorizon;
  portfolioValue: number;
  /** Loss threshold in currency, always expressed as a positive number. */
  varAmount: number;
  /** VaR expressed as a positive fraction of the portfolio value. */
  varPercent: number;
  esAmount: number;
  esPercent: number;
  meanDailyReturn: number;
  dailyVolatility: number;
  annualVolatility: number;
  observations: number;
  simulations?: number;
}

export interface BacktestPoint {
  index: number;
  date: string;
  /** Realised daily return of the portfolio (decimal). */
  actualReturn: number;
  /** Realised P&L in currency for the current portfolio value. */
  actualPnL: number;
  /** One-day VaR forecast as a positive fraction of portfolio value. */
  varPercent: number;
  varAmount: number;
  /** True when the realised loss is strictly larger than the VaR forecast. */
  violation: boolean;
}

export interface BacktestResult {
  points: BacktestPoint[];
  observations: number;
  violations: number;
  violationRate: number;
  expectedRate: number;
  confidence: ConfidenceLevel;
  window: number;
  kupiecLR: number;
  kupiecPValue: number;
  verdict: 'pass' | 'fail';
}

export interface StressAssetResult {
  assetId: string;
  name: string;
  ticker: string;
  assetClass: AssetClass;
  value: number;
  shock: number;
  lossAmount: number;
  postShockValue: number;
}

export interface StressResult {
  scenarioId: string;
  scenarioName: string;
  totalLoss: number;
  lossPercent: number;
  postShockValue: number;
  byAsset: StressAssetResult[];
}

export interface StressScenario {
  id: string;
  name: string;
  subtitle: string;
  description: string;
  icon: 'crash' | 'rates' | 'equity' | 'custom';
  /** Parallel shift of the yield curve, decimal (0.02 = +200 bp). Fixed income only. */
  rateShock?: number;
  /** Direct price shocks keyed by asset id (decimal: -0.35 = -35%). */
  shocks: Record<string, number>;
}

export type RiskLevel = 'Low' | 'Moderate' | 'High' | 'Very High';

export interface RiskAssessment {
  score: number;
  level: RiskLevel;
  headline: string;
  summary: string;
  factors: {
    label: string;
    score: number;
    description: string;
  }[];
}

export type AlertSeverity = 'critical' | 'warning' | 'info';

export interface RiskAlert {
  id: string;
  title: string;
  description: string;
  date: string;
  severity: AlertSeverity;
  category: string;
}

export interface HistogramBin {
  label: string;
  mid: number;
  count: number;
  from: number;
  to: number;
}

export interface PerformancePoint {
  date: string;
  value: number;
  returnSinceStart: number;
}
