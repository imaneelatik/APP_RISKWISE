/**
 * Portfolio definition used across RISKWISE.
 *
 * IMPORTANT: this is an ILLUSTRATIVE academic portfolio. Weights, volatilities,
 * betas and durations are plausible values for a diversified Moroccan portfolio,
 * but they are not live market data. Every figure displayed in the application
 * is computed from these inputs and from the simulated return series in
 * `marketData.ts`.
 */

import type { Asset, AssetClass } from '../types';

/** Reference value of the portfolio, in MAD. Users can override it in the UI. */
export const BASE_PORTFOLIO_VALUE = 1_250_000;

/** Moroccan 10-year sovereign yield proxy, annualised (2.5%). */
export const RISK_FREE_RATE = 0.025;

export const ASSETS: Asset[] = [
  {
    id: 'atw',
    name: 'Attijariwafa Bank',
    ticker: 'ATW',
    assetClass: 'Moroccan Equity',
    weight: 0.17,
    annualVolatility: 0.27,
    beta: 1.15,
    color: '#2563EB',
  },
  {
    id: 'iam',
    name: 'Maroc Telecom',
    ticker: 'IAM',
    assetClass: 'Moroccan Equity',
    weight: 0.14,
    annualVolatility: 0.21,
    beta: 0.65,
    color: '#3B82F6',
  },
  {
    id: 'bcp',
    name: 'Banque Centrale Populaire',
    ticker: 'BCP',
    assetClass: 'Moroccan Equity',
    weight: 0.11,
    annualVolatility: 0.29,
    beta: 1.2,
    color: '#60A5FA',
  },
  {
    id: 'gov-bond',
    name: 'Moroccan Treasury Bonds 10Y',
    ticker: 'MA-10Y',
    assetClass: 'Government Bonds',
    weight: 0.22,
    annualVolatility: 0.055,
    beta: 0.1,
    modifiedDuration: 7.4,
    convexity: 68,
    color: '#0D9488',
  },
  {
    id: 'corp-bond',
    name: 'Corporate Bonds (IG)',
    ticker: 'CORP-IG',
    assetClass: 'Corporate Bonds',
    weight: 0.13,
    annualVolatility: 0.07,
    beta: 0.18,
    modifiedDuration: 4.6,
    convexity: 24,
    color: '#14B8A6',
  },
  {
    id: 'sp500',
    name: 'S&P 500 ETF',
    ticker: 'SPY',
    assetClass: 'International Equity',
    weight: 0.12,
    annualVolatility: 0.165,
    beta: 0.9,
    color: '#6366F1',
  },
  {
    id: 'gold',
    name: 'Gold (XAU/USD)',
    ticker: 'XAU',
    assetClass: 'Commodity',
    weight: 0.06,
    annualVolatility: 0.155,
    beta: -0.12,
    color: '#F59E0B',
  },
  {
    id: 'cash',
    name: 'Money Market / Cash',
    ticker: 'CASH',
    assetClass: 'Cash',
    weight: 0.05,
    annualVolatility: 0.004,
    beta: 0.01,
    color: '#94A3B8',
  },
];

/** Cash shocks are assumed nil for every scenario (capital preservation). */
export const CASH_SHOCK = 0;

export const ASSET_CLASS_ORDER: AssetClass[] = [
  'Moroccan Equity',
  'International Equity',
  'Government Bonds',
  'Corporate Bonds',
  'Commodity',
  'Cash',
];

/** Total invested weight — a sanity check displayed in the reports section. */
export const TOTAL_WEIGHT = ASSETS.reduce((sum, asset) => sum + asset.weight, 0);
