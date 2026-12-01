/**
 * RISKWISE — financial risk engine.
 *
 * Every number shown in the application is produced by the functions below.
 * The formulas are the standard ones taught in market-risk courses:
 *
 *  Historical simulation : VaR is the empirical quantile of the return distribution.
 *  Parametric (variance–covariance) : assumes normal returns,
 *      VaR(%) = z_alpha * sigma * sqrt(h) - mu * h
 *  Monte Carlo : simulates a large number of return paths and takes the quantile.
 *
 * Sign convention: a VaR of 2% means "the portfolio is expected to lose at most
 * 2% of its value over the horizon, with the chosen confidence level". Results
 * are returned as positive loss magnitudes.
 */

import type {
  Asset,
  BacktestPoint,
  BacktestResult,
  ConfidenceLevel,
  HistogramBin,
  InvestmentHorizon,
  RiskAssessment,
  RiskLevel,
  StressResult,
  StressScenario,
  VaRResult,
  VarMethod,
} from '../types';

export const TRADING_DAYS_PER_YEAR = 252;
export const CONFIDENCE_LEVELS: ConfidenceLevel[] = [0.9, 0.95, 0.99];
export const HORIZONS: InvestmentHorizon[] = [1, 10];

/* -------------------------------------------------------------------------- */
/*  Basic statistics                                                          */
/* -------------------------------------------------------------------------- */

export function mean(values: number[]): number {
  if (values.length === 0) return 0;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

/** Sample standard deviation (denominator n - 1). */
export function sampleStdDev(values: number[]): number {
  if (values.length < 2) return 0;
  const average = mean(values);
  const variance =
    values.reduce((sum, value) => sum + (value - average) ** 2, 0) / (values.length - 1);
  return Math.sqrt(variance);
}

/** Annualise a daily volatility with the square-root-of-time rule. */
export function annualizedVolatility(dailyReturns: number[]): number {
  return sampleStdDev(dailyReturns) * Math.sqrt(TRADING_DAYS_PER_YEAR);
}

/**
 * Empirical quantile with linear interpolation (Hyndman–Fan type 7, the default
 * of most statistical packages). `p` is a probability between 0 and 1.
 */
export function quantile(values: number[], p: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  if (sorted.length === 1) return sorted[0];
  const position = (sorted.length - 1) * p;
  const lower = Math.floor(position);
  const upper = Math.ceil(position);
  if (lower === upper) return sorted[lower];
  return sorted[lower] + (sorted[upper] - sorted[lower]) * (position - lower);
}

/** Lowest value of the series (used for "worst day" indicators). */
export function minimum(values: number[]): number {
  return values.length ? Math.min(...values) : 0;
}

export function maximum(values: number[]): number {
  return values.length ? Math.max(...values) : 0;
}

/* -------------------------------------------------------------------------- */
/*  Normal distribution helpers                                               */
/* -------------------------------------------------------------------------- */

/**
 * Inverse standard normal CDF (Acklam's rational approximation, accuracy ~1e-9).
 * Used to obtain the z-score of a confidence level (1.645 for 95%, 2.326 for 99%).
 */
export function normalInverseCdf(p: number): number {
  if (p <= 0) return Number.NEGATIVE_INFINITY;
  if (p >= 1) return Number.POSITIVE_INFINITY;

  const a = [
    -3.969683028665376e1, 2.209460984245205e2, -2.759285104469687e2,
    1.38357751867269e2, -3.066479806614716e1, 2.506628277459239,
  ];
  const b = [
    -5.447609879822406e1, 1.615858368580409e2, -1.556989798598866e2,
    6.680131188771972e1, -1.328068155288572e1,
  ];
  const c = [
    -7.784894002430293e-3, -3.223964580411365e-1, -2.400758277161838,
    -2.549732539343734, 4.374664141464968, 2.938163982698783,
  ];
  const d = [
    7.784695709041462e-3, 3.224671290700398e-1, 2.445134137142996,
    3.754408661907416,
  ];

  const pLow = 0.02425;
  const pHigh = 1 - pLow;
  let q: number;
  let r: number;

  if (p < pLow) {
    q = Math.sqrt(-2 * Math.log(p));
    return (
      (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
      ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1)
    );
  }
  if (p > pHigh) {
    q = Math.sqrt(-2 * Math.log(1 - p));
    return (
      -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
      ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1)
    );
  }
  q = p - 0.5;
  r = q * q;
  return (
    ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q) /
    (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1)
  );
}

/** Standard normal probability density function. */
export function normalPdf(x: number): number {
  return Math.exp(-0.5 * x * x) / Math.sqrt(2 * Math.PI);
}

/** Complementary error function (Numerical Recipes approximation). */
export function erfc(x: number): number {
  const t = 1 / (1 + 0.5 * Math.abs(x));
  const tau =
    t *
    Math.exp(
      -x * x -
        1.26551223 +
        t *
          (1.00002368 +
            t *
              (0.37409196 +
                t *
                  (0.09678418 +
                    t *
                      (-0.18628806 +
                        t *
                          (0.27886807 +
                            t *
                              (-1.13520398 +
                                t * (1.48851587 + t * (-0.82215223 + t * 0.17087277)))))))),
    );
  return x >= 0 ? tau : 2 - tau;
}

/**
 * p-value of a chi-square statistic with one degree of freedom, used for the
 * Kupiec proportion-of-failures backtest.
 */
export function chiSquare1PValue(statistic: number): number {
  if (statistic <= 0) return 1;
  return erfc(Math.sqrt(statistic / 2));
}

/* -------------------------------------------------------------------------- */
/*  Value at Risk                                                            */
/* -------------------------------------------------------------------------- */

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function gaussian(rand: () => number): number {
  let u = 0;
  let v = 0;
  while (u === 0) u = rand();
  while (v === 0) v = rand();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

/**
 * Build overlapping h-day compounded returns from a daily series.
 * Example: with h = 10, each observation is the return obtained by holding the
 * portfolio for 10 consecutive trading days.
 * The horizon is a plain number so the helper can be reused (and tested) with
 * any holding period, not only the two horizons offered by the UI.
 */
export function holdingPeriodReturns(dailyReturns: number[], horizon: number): number[] {
  if (horizon <= 1) return [...dailyReturns];
  if (horizon > dailyReturns.length) return [];
  const results: number[] = [];
  for (let start = 0; start + horizon <= dailyReturns.length; start += 1) {
    let growth = 1;
    for (let day = 0; day < horizon; day += 1) {
      growth *= 1 + dailyReturns[start + day];
    }
    results.push(growth - 1);
  }
  return results;
}

export const METHOD_LABELS: Record<VarMethod, string> = {
  historical: 'Historical simulation',
  parametric: 'Parametric VaR',
  monteCarlo: 'Monte Carlo simulation',
};

/** Historical simulation: empirical quantile of realised (or simulated) returns. */
export function historicalVaR(
  dailyReturns: number[],
  confidence: ConfidenceLevel,
  horizon: InvestmentHorizon,
  portfolioValue: number,
): VaRResult {
  const horizonReturns = holdingPeriodReturns(dailyReturns, horizon);
  const q = quantile(horizonReturns, 1 - confidence);
  const varPercent = Math.max(0, -q);

  // Expected Shortfall = average loss of the observations worse than VaR.
  const tail = horizonReturns.filter((value) => value <= q);
  const tailAverage = tail.length > 0 ? mean(tail) : q;
  const esPercent = Math.max(varPercent, -tailAverage);

  return {
    method: 'historical',
    methodLabel: METHOD_LABELS.historical,
    confidence,
    horizon,
    portfolioValue,
    varAmount: varPercent * portfolioValue,
    varPercent,
    esAmount: esPercent * portfolioValue,
    esPercent,
    meanDailyReturn: mean(dailyReturns),
    dailyVolatility: sampleStdDev(dailyReturns),
    annualVolatility: annualizedVolatility(dailyReturns),
    observations: horizonReturns.length,
  };
}

/** Parametric variance–covariance VaR, assuming normally distributed returns. */
export function parametricVaR(
  dailyReturns: number[],
  confidence: ConfidenceLevel,
  horizon: InvestmentHorizon,
  portfolioValue: number,
): VaRResult {
  const mu = mean(dailyReturns);
  const sigma = sampleStdDev(dailyReturns);
  const z = normalInverseCdf(confidence);
  const scale = Math.sqrt(horizon);

  // VaR = z * sigma * sqrt(h) - mu * h  (positive = loss)
  const varPercent = Math.max(0, z * sigma * scale - mu * horizon);

  // ES for a normal distribution: sigma * phi(z) / (1 - alpha) - mu * h
  const esRaw = (sigma * scale * normalPdf(z)) / (1 - confidence) - mu * horizon;
  const esPercent = Math.max(varPercent, esRaw);

  return {
    method: 'parametric',
    methodLabel: METHOD_LABELS.parametric,
    confidence,
    horizon,
    portfolioValue,
    varAmount: varPercent * portfolioValue,
    varPercent,
    esAmount: esPercent * portfolioValue,
    esPercent,
    meanDailyReturn: mu,
    dailyVolatility: sigma,
    annualVolatility: annualizedVolatility(dailyReturns),
    observations: dailyReturns.length,
  };
}

/** Monte Carlo VaR: simulate normal daily returns over the holding horizon. */
export function monteCarloVaR(
  dailyReturns: number[],
  confidence: ConfidenceLevel,
  horizon: InvestmentHorizon,
  portfolioValue: number,
  simulations = 10000,
  seed = 20261115,
): VaRResult {
  const mu = mean(dailyReturns);
  const sigma = sampleStdDev(dailyReturns);
  const rand = mulberry32(seed);

  // Simulate `simulations` paths of `horizon` trading days, compounded.
  const simulatedReturns: number[] = new Array(simulations);
  for (let simulation = 0; simulation < simulations; simulation += 1) {
    let growth = 1;
    for (let day = 0; day < horizon; day += 1) {
      growth *= 1 + (mu + sigma * gaussian(rand));
    }
    simulatedReturns[simulation] = growth - 1;
  }

  const q = quantile(simulatedReturns, 1 - confidence);
  const varPercent = Math.max(0, -q);
  const tail = simulatedReturns.filter((value) => value <= q);
  const esPercent = Math.max(
    varPercent,
    tail.length > 0 ? -mean(tail) : varPercent,
  );

  return {
    method: 'monteCarlo',
    methodLabel: METHOD_LABELS.monteCarlo,
    confidence,
    horizon,
    portfolioValue,
    varAmount: varPercent * portfolioValue,
    varPercent,
    esAmount: esPercent * portfolioValue,
    esPercent,
    meanDailyReturn: mu,
    dailyVolatility: sigma,
    annualVolatility: annualizedVolatility(dailyReturns),
    observations: dailyReturns.length,
    simulations,
  };
}

/** Dispatcher used by the VaR calculator page. */
export function computeVaR(
  method: VarMethod,
  dailyReturns: number[],
  confidence: ConfidenceLevel,
  horizon: InvestmentHorizon,
  portfolioValue: number,
): VaRResult {
  switch (method) {
    case 'parametric':
      return parametricVaR(dailyReturns, confidence, horizon, portfolioValue);
    case 'monteCarlo':
      return monteCarloVaR(dailyReturns, confidence, horizon, portfolioValue);
    case 'historical':
    default:
      return historicalVaR(dailyReturns, confidence, horizon, portfolioValue);
  }
}

/** Compute the three methodologies for the same inputs (comparison table). */
export function compareVaRMethods(
  dailyReturns: number[],
  confidence: ConfidenceLevel,
  horizon: InvestmentHorizon,
  portfolioValue: number,
): VaRResult[] {
  return (['historical', 'parametric', 'monteCarlo'] as VarMethod[]).map((method) =>
    computeVaR(method, dailyReturns, confidence, horizon, portfolioValue),
  );
}

/* -------------------------------------------------------------------------- */
/*  Backtesting                                                              */
/* -------------------------------------------------------------------------- */

/**
 * Rolling-window historical backtest (Kupiec proportion-of-failures test).
 *
 * For each day t, a 1-day VaR is estimated using ONLY the previous `window`
 * returns (no look-ahead bias) and compared with the realised return on day t.
 * A violation occurs when the realised loss exceeds the VaR forecast.
 */
export function runBacktest(
  dailyReturns: number[],
  dates: string[],
  confidence: ConfidenceLevel,
  portfolioValue: number,
  window = 250,
): BacktestResult {
  const points: BacktestPoint[] = [];
  const start = Math.min(window, dailyReturns.length - 1);

  for (let i = start; i < dailyReturns.length; i += 1) {
    const estimationWindow = dailyReturns.slice(i - window, i);
    const q = quantile(estimationWindow, 1 - confidence);
    const varPercent = Math.max(0, -q);
    const actualReturn = dailyReturns[i];
    const violation = actualReturn < -varPercent;

    points.push({
      index: i,
      date: dates[i],
      actualReturn,
      actualPnL: actualReturn * portfolioValue,
      varPercent,
      varAmount: varPercent * portfolioValue,
      violation,
    });
  }

  const observations = points.length;
  const violations = points.filter((point) => point.violation).length;
  const violationRate = observations > 0 ? violations / observations : 0;
  const expectedRate = 1 - confidence;

  // Kupiec likelihood-ratio statistic (unconditional coverage test).
  const n = observations;
  const x = violations;
  const p = expectedRate;
  let kupiecLR = 0;
  if (x > 0 && x < n) {
    const observedRate = x / n;
    const logNull = (n - x) * Math.log(1 - p) + x * Math.log(p);
    const logAlt = (n - x) * Math.log(1 - observedRate) + x * Math.log(observedRate);
    kupiecLR = -2 * (logNull - logAlt);
  } else if (x === 0) {
    kupiecLR = -2 * n * Math.log(1 - p);
  } else {
    kupiecLR = -2 * n * Math.log(p);
  }

  const kupiecPValue = chiSquare1PValue(kupiecLR);

  return {
    points,
    observations,
    violations,
    violationRate,
    expectedRate,
    confidence,
    window,
    kupiecLR,
    kupiecPValue,
    verdict: kupiecPValue > 0.05 ? 'pass' : 'fail',
  };
}

/**
 * Two-sided confidence interval for a binomial proportion (Wald interval,
 * normal approximation). Used to show the sampling uncertainty around an
 * observed VaR violation rate: p ± z * sqrt(p(1-p)/n), clamped to [0, 1].
 */
export function binomialConfidenceInterval(
  successes: number,
  trials: number,
  confidence = 0.95,
): { lower: number; upper: number } {
  if (trials <= 0) return { lower: 0, upper: 1 };
  const proportion = Math.min(1, Math.max(0, successes / trials));
  const z = normalInverseCdf((1 + confidence) / 2);
  const standardError = Math.sqrt((proportion * (1 - proportion)) / trials);
  return {
    lower: Math.max(0, proportion - z * standardError),
    upper: Math.min(1, proportion + z * standardError),
  };
}

/* -------------------------------------------------------------------------- */
/*  Portfolio statistics                                                     */
/* -------------------------------------------------------------------------- */

export function maxDrawdown(values: number[]): number {
  let peak = values[0] ?? 0;
  let worst = 0;
  for (const value of values) {
    if (value > peak) peak = value;
    if (peak > 0) {
      const drawdown = (value - peak) / peak;
      if (drawdown < worst) worst = drawdown;
    }
  }
  return Math.abs(worst);
}

export function annualizedReturn(values: number[]): number {
  if (values.length < 2 || values[0] <= 0) return 0;
  const periods = values.length - 1;
  const growth = values[values.length - 1] / values[0];
  return growth ** (TRADING_DAYS_PER_YEAR / periods) - 1;
}

export function sharpeRatio(
  portfolioAnnualReturn: number,
  annualVolatilityValue: number,
  riskFreeRate: number,
): number {
  if (annualVolatilityValue <= 0) return 0;
  return (portfolioAnnualReturn - riskFreeRate) / annualVolatilityValue;
}

/* -------------------------------------------------------------------------- */
/*  Risk scoring                                                             */
/* -------------------------------------------------------------------------- */

const RISK_LEVELS: { max: number; level: RiskLevel; headline: string }[] = [
  { max: 30, level: 'Low', headline: 'Conservative risk profile' },
  { max: 50, level: 'Moderate', headline: 'Balanced risk profile' },
  { max: 70, level: 'High', headline: 'Elevated risk profile' },
  { max: 100, level: 'Very High', headline: 'Aggressive risk profile' },
];

/**
 * Composite risk score (0–100) combining four normalised risk drivers:
 * volatility (40%), tail risk / VaR (30%), historical drawdown (18%) and
 * concentration measured by the Herfindahl–Hirschman index (12%).
 */
export function assessRisk(
  annualVolatilityValue: number,
  var95Percent: number,
  drawdown: number,
  herfindahlIndex: number,
): RiskAssessment {
  const clamp = (value: number) => Math.min(100, Math.max(0, value));

  const volScore = clamp((annualVolatilityValue / 0.3) * 100);
  const tailScore = clamp((var95Percent / 0.04) * 100);
  const drawdownScore = clamp((drawdown / 0.3) * 100);
  const concentrationScore = clamp(((herfindahlIndex - 0.08) / 0.22) * 100);

  const score = Math.round(
    0.4 * volScore + 0.3 * tailScore + 0.18 * drawdownScore + 0.12 * concentrationScore,
  );

  const bucket = RISK_LEVELS.find((entry) => score < entry.max) ?? RISK_LEVELS[RISK_LEVELS.length - 1];

  return {
    score,
    level: bucket.level,
    headline: bucket.headline,
    summary:
      bucket.level === 'Low'
        ? 'Portfolio risk remains contained. Monitoring is sufficient at the current allocation.'
        : bucket.level === 'Moderate'
          ? 'Risk is acceptable but sensitive to an equity market correction. Diversification cushions losses.'
          : bucket.level === 'High'
            ? 'Risk is elevated relative to a balanced mandate. Consider reducing equity exposure or hedging.'
            : 'Risk exceeds a prudent mandate. Immediate de-risking or hedging is recommended.',
    factors: [
      {
        label: 'Market volatility',
        score: Math.round(volScore),
        description: `${(annualVolatilityValue * 100).toFixed(1)}% annualised`,
      },
      {
        label: 'Tail risk (VaR 95%)',
        score: Math.round(tailScore),
        description: `${(var95Percent * 100).toFixed(2)}% of value at risk, 1 day`,
      },
      {
        label: 'Historical drawdown',
        score: Math.round(drawdownScore),
        description: `${(drawdown * 100).toFixed(1)}% maximum peak-to-trough`,
      },
      {
        label: 'Concentration (HHI)',
        score: Math.round(concentrationScore),
        description: `HHI of ${herfindahlIndex.toFixed(3)} across 8 holdings`,
      },
    ],
  };
}

/** Herfindahl–Hirschman index of portfolio weights (0 = perfectly diversified). */
export function herfindahlIndex(assets: Asset[]): number {
  return assets.reduce((sum, asset) => sum + asset.weight ** 2, 0);
}

/* -------------------------------------------------------------------------- */
/*  Stress testing                                                           */
/* -------------------------------------------------------------------------- */

/**
 * Re-price one asset under a scenario.
 * Fixed-income instruments are shocked with the duration/convexity approximation:
 *   dP/P ≈ -D_mod * dy + 0.5 * convexity * dy^2
 * Other assets use the scenario's direct price shock.
 */
export function assetShock(asset: Asset, scenario: StressScenario): number {
  if (scenario.rateShock !== undefined && asset.modifiedDuration !== undefined) {
    const dy = scenario.rateShock;
    const durationEffect = -asset.modifiedDuration * dy;
    const convexityEffect = 0.5 * (asset.convexity ?? 0) * dy * dy;
    return durationEffect + convexityEffect;
  }
  return scenario.shocks[asset.id] ?? 0;
}

/** Aggregate a scenario over the whole portfolio. */
export function computeStressResult(
  assets: Asset[],
  scenario: StressScenario,
  totalValue: number,
): StressResult {
  const byAsset = assets
    .map((asset) => {
      const value = asset.weight * totalValue;
      const shock = assetShock(asset, scenario);
      // Explicit zero guard avoids propagating IEEE negative zero (-0) into the UI.
      const lossAmount = shock === 0 || value === 0 ? 0 : -shock * value;
      return {
        assetId: asset.id,
        name: asset.name,
        ticker: asset.ticker,
        assetClass: asset.assetClass,
        value,
        shock,
        lossAmount,
        postShockValue: value - lossAmount,
      };
    })
    .sort((a, b) => b.lossAmount - a.lossAmount);

  const totalLoss = byAsset.reduce((sum, row) => sum + row.lossAmount, 0);

  return {
    scenarioId: scenario.id,
    scenarioName: scenario.name,
    totalLoss,
    lossPercent: totalValue > 0 ? totalLoss / totalValue : 0,
    postShockValue: totalValue - totalLoss,
    byAsset,
  };
}

/* -------------------------------------------------------------------------- */
/*  Chart helpers                                                            */
/* -------------------------------------------------------------------------- */

/** Histogram of daily returns for the risk-distribution chart. */
export function buildHistogram(returns: number[], bins = 26): HistogramBin[] {
  const low = minimum(returns);
  const high = maximum(returns);
  const width = (high - low) / bins || 1;
  const counts = new Array(bins).fill(0);

  for (const value of returns) {
    let index = Math.floor((value - low) / width);
    if (index >= bins) index = bins - 1;
    if (index < 0) index = 0;
    counts[index] += 1;
  }

  return counts.map((count, index) => {
    const from = low + index * width;
    const to = from + width;
    return {
      label: `${(from * 100).toFixed(1)}%`,
      mid: (from + to) / 2,
      from,
      to,
      count,
    };
  });
}

/** Build the equity-curve data shown on the dashboard for a given lookback. */export function performanceSeries(
  dates: string[],
  values: number[],
  lookbackDays: number,
): { date: string; value: number; returnSinceStart: number }[] {
  const start = Math.max(0, dates.length - lookbackDays);
  const sliceDates = dates.slice(start);
  const sliceValues = values.slice(start);
  const base = sliceValues[0] || 1;
  return sliceDates.map((date, index) => ({
    date,
    value: sliceValues[index],
    returnSinceStart: (sliceValues[index] / base - 1) * 100,
  }));
}
