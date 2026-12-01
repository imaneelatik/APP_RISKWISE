/**
 * Builds the validated risk snapshot sent to the Python AI backend.
 *
 * The financial numbers are computed here, by the audited TypeScript engine,
 * and never by Gemini. The backend only checks the snapshot's internal
 * consistency and asks the model to explain it.
 *
 * Unit convention (mirrors `backend/app/schemas.py`):
 *   * percentages and rates are decimals (0.0105 = 1.05%);
 *   * VaR and Expected Shortfall are positive loss magnitudes;
 *   * monetary amounts are in MAD.
 */

import { ASSETS } from '../data/portfolio';
import { simulatedMarket } from '../data/marketData';
import { STRESS_SCENARIOS } from '../data/stressScenarios';
import {
  annualizedReturn,
  annualizedVolatility,
  assessRisk,
  computeStressResult,
  herfindahlIndex,
  historicalVaR,
  maxDrawdown,
  runBacktest,
} from './finance';
import type { RiskLevel, VarMethod } from '../types';

export interface AiHolding {
  ticker: string;
  weight: number;
}

export interface AiStressSummary {
  name: string;
  /** Positive = loss, negative = gain. */
  loss_percent: number;
}

export interface AiBacktestSummary {
  violations: number;
  observations: number;
  expected_rate: number;
}

/** Exact shape accepted by `POST /api/chat` and `POST /api/risk-analysis`. */
export interface AiRiskSnapshot {
  portfolio_value: number;
  currency: string;
  confidence: number;
  horizon_days: number;
  method: VarMethod;
  var_percent: number;
  var_amount: number;
  es_percent: number;
  es_amount: number;
  annual_volatility: number;
  annual_return: number;
  max_drawdown: number;
  risk_score: number;
  risk_level: RiskLevel;
  backtest: AiBacktestSummary;
  top_holdings: AiHolding[];
  stress_scenarios: AiStressSummary[];
  data_source: 'simulated';
}

/** Baseline displayed by the dashboard: 1-day historical VaR at 95%. */
export const SNAPSHOT_CONFIDENCE = 0.95;
export const SNAPSHOT_HORIZON_DAYS = 1;
export const SNAPSHOT_METHOD: VarMethod = 'historical';

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * Compute the snapshot for the current portfolio value.
 *
 * Percentages, volatility, drawdown, risk score and stress losses do not depend
 * on the portfolio size; only the monetary amounts scale with it.
 */
export function buildRiskSnapshot(totalValue: number): AiRiskSnapshot {
  const returns = simulatedMarket.portfolioReturns;
  const dates = simulatedMarket.dates;
  const values = simulatedMarket.portfolioValues;

  const var95 = historicalVaR(
    returns,
    SNAPSHOT_CONFIDENCE,
    SNAPSHOT_HORIZON_DAYS,
    totalValue,
  );
  const annualVol = annualizedVolatility(returns);
  const drawdown = maxDrawdown(values);
  const risk = assessRisk(annualVol, var95.varPercent, drawdown, herfindahlIndex(ASSETS));
  const backtest = runBacktest(returns, dates, SNAPSHOT_CONFIDENCE, totalValue);

  const topHoldings = [...ASSETS]
    .sort((left, right) => right.weight - left.weight)
    .map((asset) => ({ ticker: asset.ticker, weight: asset.weight }));

  const stressScenarios = STRESS_SCENARIOS.map((scenario) => {
    const result = computeStressResult(ASSETS, scenario, totalValue);
    return {
      name: result.scenarioName,
      loss_percent: clamp(result.lossPercent, -1, 1),
    };
  });

  return {
    portfolio_value: totalValue,
    currency: 'MAD',
    confidence: SNAPSHOT_CONFIDENCE,
    horizon_days: SNAPSHOT_HORIZON_DAYS,
    method: SNAPSHOT_METHOD,
    var_percent: var95.varPercent,
    var_amount: var95.varAmount,
    es_percent: var95.esPercent,
    es_amount: var95.esAmount,
    annual_volatility: annualVol,
    annual_return: annualizedReturn(values),
    max_drawdown: drawdown,
    risk_score: risk.score,
    risk_level: risk.level,
    backtest: {
      violations: backtest.violations,
      observations: backtest.observations,
      expected_rate: backtest.expectedRate,
    },
    top_holdings: topHoldings,
    stress_scenarios: stressScenarios,
    data_source: 'simulated',
  };
}
