/**
 * Resampling / test-data generation for RISKWISE.
 *
 * The series below are SIMULATED, not observed market prices. A deterministic
 * pseudo-random generator is used so that the dashboard is reproducible:
 * the same seed always produces the same 3-year history.
 *
 * Generation model (single-factor market model):
 *   r_i,t = beta_i * r_m,t + epsilon_i,t
 * where r_m is the market return and epsilon_i is asset-specific risk.
 * This produces realistic, automatically correlated asset returns without
 * hard-coding a large correlation matrix. Occasional negative jumps are added
 * to the market factor to reproduce the fat tails observed in real equity data.
 *
 * The market factor is standardised (zero mean, unit variance) before being
 * rescaled to the intended annual drift and volatility. This "moment matching"
 * keeps the simulated period representative of its calibration targets while
 * preserving the shape of the return distribution (including jumps and tails).
 */

import { ASSETS, BASE_PORTFOLIO_VALUE } from './portfolio';

const TRADING_DAYS = 756; // 3 years of business days
const MARKET_ANNUAL_RETURN = 0.14;
const MARKET_ANNUAL_VOLATILITY = 0.16;
const SEED = 20260517;

/** Small, fast, deterministic PRNG (Mulberry32). */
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

/** Box–Muller transform: turns two uniforms into one standard normal draw. */
function gaussian(rand: () => number): number {
  let u = 0;
  let v = 0;
  while (u === 0) u = rand();
  while (v === 0) v = rand();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

/** Build the list of business days ending on a fixed reference date. */
function buildBusinessDays(count: number, endDate: Date): string[] {
  const dates: string[] = [];
  const cursor = new Date(endDate.getTime());
  while (dates.length < count) {
    const day = cursor.getUTCDay();
    if (day !== 0 && day !== 6) {
      dates.unshift(cursor.toISOString().slice(0, 10));
    }
    cursor.setUTCDate(cursor.getUTCDate() - 1);
  }
  return dates;
}

function buildSimulation() {
  const rand = mulberry32(SEED);
  const dates = buildBusinessDays(TRADING_DAYS, new Date(Date.UTC(2026, 10, 13)));

  const dailyMarketVol = MARKET_ANNUAL_VOLATILITY / Math.sqrt(252);
  const dailyMarketDrift = MARKET_ANNUAL_RETURN / 252;

  // --- Market factor, including occasional jumps (fat tails) ---
  const rawMarketReturns = dates.map(() => {
    const normalShock = gaussian(rand) * dailyMarketVol;
    // 3.5% probability of a negative jump of 1.5 to 4 daily sigmas.
    const jump = rand() < 0.035 ? -(1.5 + rand() * 2.5) * dailyMarketVol : 0;
    return dailyMarketDrift + normalShock + jump;
  });

  // Standardise then rescale: guarantees the intended realised drift/vol.
  const rawMean = rawMarketReturns.reduce((sum, value) => sum + value, 0) / rawMarketReturns.length;
  const rawVariance =
    rawMarketReturns.reduce((sum, value) => sum + (value - rawMean) ** 2, 0) /
    (rawMarketReturns.length - 1);
  const rawStdDev = Math.sqrt(rawVariance) || 1;
  const marketReturns = rawMarketReturns.map(
    (value) => dailyMarketDrift + ((value - rawMean) / rawStdDev) * dailyMarketVol,
  );

  // --- Asset returns through the single-factor model ---
  const assetReturns: Record<string, number[]> = {};
  for (const asset of ASSETS) {
    const dailyAssetVol = asset.annualVolatility / Math.sqrt(252);
    const systematicVariance = (asset.beta * dailyMarketVol) ** 2;
    const totalVariance = dailyAssetVol ** 2;
    // Residual variance = total variance - variance explained by the market.
    const idiosyncraticVol = Math.sqrt(Math.max(totalVariance - systematicVariance, 1e-12));

    assetReturns[asset.id] = marketReturns.map(
      (marketReturn) => asset.beta * marketReturn + gaussian(rand) * idiosyncraticVol,
    );
  }

  // --- Portfolio returns = weighted sum of asset returns (daily rebalancing) ---
  const portfolioReturns = dates.map((_, index) =>
    ASSETS.reduce(
      (total, asset) => total + asset.weight * assetReturns[asset.id][index],
      0,
    ),
  );

  // --- Equity curve, scaled so that the last value equals the reference value ---
  const rawValues: number[] = [1];
  for (let i = 1; i < portfolioReturns.length; i += 1) {
    rawValues.push(rawValues[i - 1] * (1 + portfolioReturns[i]));
  }
  const scale = BASE_PORTFOLIO_VALUE / rawValues[rawValues.length - 1];
  const portfolioValues = rawValues.map((value) => value * scale);

  return {
    dates,
    marketReturns,
    assetReturns,
    portfolioReturns,
    portfolioValues,
  };
}

export const simulatedMarket = buildSimulation();

export const SIMULATION_SEED = SEED;
export const SIMULATED_PERIOD = {
  start: simulatedMarket.dates[0],
  end: simulatedMarket.dates[simulatedMarket.dates.length - 1],
  observations: simulatedMarket.dates.length,
};
