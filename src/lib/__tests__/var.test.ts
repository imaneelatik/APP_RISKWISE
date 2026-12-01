import { describe, expect, it } from 'vitest';
import {
  computeVaR,
  compareVaRMethods,
  historicalVaR,
  holdingPeriodReturns,
  monteCarloVaR,
  parametricVaR,
  quantile,
} from '../finance';
import type { VaRResult } from '../../types';

/**
 * Small hand-checkable sample: 10 daily returns.
 * The 5% quantile (type 7) sits at position (10 - 1) * 0.05 = 0.45,
 * i.e. 0.45 of the way from -10.00% to -5.00% => -7.75%.
 */
const SAMPLE = [-0.1, -0.05, -0.02, 0, 0.01, 0.02, 0.03, 0.04, 0.05, 0.06];

/** Symmetric series: mean = 0, sample sd = sqrt(10 * 0.0001 / 9). */
const SYMMETRIC = [0.01, -0.01, 0.01, -0.01, 0.01, -0.01, 0.01, -0.01, 0.01, -0.01];

const sd = (values: number[]) => {
  const average = values.reduce((sum, value) => sum + value, 0) / values.length;
  return Math.sqrt(
    values.reduce((sum, value) => sum + (value - average) ** 2, 0) / (values.length - 1),
  );
};

const phi = (x: number) => Math.exp(-0.5 * x * x) / Math.sqrt(2 * Math.PI);

function expectConsistentUnits(result: VaRResult) {
  // Loss magnitudes are positive and the percentages reconcile with the amount.
  expect(result.varPercent).toBeGreaterThanOrEqual(0);
  expect(result.esPercent).toBeGreaterThanOrEqual(result.varPercent);
  expect(result.varAmount).toBeCloseTo(result.varPercent * result.portfolioValue, 6);
  expect(result.esAmount).toBeCloseTo(result.esPercent * result.portfolioValue, 6);
}

describe('holdingPeriodReturns', () => {
  it('returns a copy for a one-day horizon', () => {
    const copy = holdingPeriodReturns(SAMPLE, 1);
    expect(copy).toEqual(SAMPLE);
    expect(copy).not.toBe(SAMPLE);
  });

  it('compounds overlapping windows', () => {
    const result = holdingPeriodReturns([0.1, -0.05, 0.02], 2);
    expect(result).toHaveLength(2);
    // (1.10 * 0.95) - 1 = +4.5% and (0.95 * 1.02) - 1 = -3.1%
    expect(result[0]).toBeCloseTo(0.045, 12);
    expect(result[1]).toBeCloseTo(-0.031, 12);
  });

  it('produces n - h + 1 overlapping observations', () => {
    expect(holdingPeriodReturns(SAMPLE, 10)).toHaveLength(1);
    expect(holdingPeriodReturns(SAMPLE, 1)).toHaveLength(10);
  });

  it('matches the compounded return of the whole sample over the full horizon', () => {
    const total = holdingPeriodReturns(SAMPLE, SAMPLE.length)[0];
    const expected = SAMPLE.reduce((growth, value) => growth * (1 + value), 1) - 1;
    expect(total).toBeCloseTo(expected, 12);
  });
});

describe('historical simulation VaR', () => {
  it('reads the empirical quantile and expresses VaR as a positive loss', () => {
    const result = historicalVaR(SAMPLE, 0.95, 1, 1_000);
    expect(result.varPercent).toBeCloseTo(0.0775, 12);
    expect(result.varAmount).toBeCloseTo(77.5, 8);
    expect(result.observations).toBe(10);
    expect(result.method).toBe('historical');
    expectConsistentUnits(result);
  });

  it('uses a smaller quantile (larger loss) at 99% confidence', () => {
    const result90 = historicalVaR(SAMPLE, 0.9, 1, 1_000);
    const result95 = historicalVaR(SAMPLE, 0.95, 1, 1_000);
    const result99 = historicalVaR(SAMPLE, 0.99, 1, 1_000);

    expect(result90.varPercent).toBeCloseTo(0.055, 12);
    expect(result99.varPercent).toBeCloseTo(0.0955, 12);
    expect(result99.varPercent).toBeGreaterThan(result95.varPercent);
    expect(result95.varPercent).toBeGreaterThan(result90.varPercent);
  });

  it('averages only the observations in the tail for Expected Shortfall', () => {
    const result = historicalVaR(SAMPLE, 0.95, 1, 1_000);
    // Only -10% is at or below the -7.75% quantile.
    expect(result.esPercent).toBeCloseTo(0.1, 12);
    expectConsistentUnits(result);
  });

  it('scales linearly with the portfolio value', () => {
    const small = historicalVaR(SAMPLE, 0.95, 1, 100_000);
    const large = historicalVaR(SAMPLE, 0.95, 1, 1_000_000);
    expect(large.varAmount / small.varAmount).toBeCloseTo(10, 10);
    expect(large.varPercent).toBeCloseTo(small.varPercent, 12);
  });

  it('compounds the horizon instead of scaling by sqrt(h)', () => {
    // Ten consecutive -0.5% days compound to 1 - 0.995^10 = -4.889%.
    const declining = new Array(60).fill(-0.005);
    const oneDay = historicalVaR(declining, 0.95, 1, 1_000);
    const tenDay = historicalVaR(declining, 0.95, 10, 1_000);

    expect(oneDay.varPercent).toBeCloseTo(0.005, 12);
    expect(tenDay.varPercent).toBeCloseTo(1 - Math.pow(0.995, 10), 12);
    expect(tenDay.observations).toBe(51); // 60 - 10 + 1 overlapping windows
    // Compounding a run of losses is far more severe than sqrt(h) scaling.
    expect(tenDay.varPercent).toBeGreaterThan(oneDay.varPercent * Math.sqrt(10));
  });

  it('never reports a negative VaR when the horizon return is positive', () => {
    // The ten sample returns compound to a gain, so there is no loss to report.
    const result = historicalVaR(SAMPLE, 0.95, 10, 1_000);
    expect(result.varPercent).toBe(0);
    expect(result.esPercent).toBeGreaterThanOrEqual(0);
  });
});

describe('parametric (variance-covariance) VaR', () => {
  it('matches z * sigma for a zero-mean sample at a one-day horizon', () => {
    const sigma = sd(SYMMETRIC);
    const z = 1.6448536269514722;
    const result = parametricVaR(SYMMETRIC, 0.95, 1, 1_000_000);

    expect(sigma).toBeCloseTo(0.0105409255338946, 12);
    // The implementation uses Acklam's approximation (~1e-9), so compare the
    // implied z-score rather than the raw product at full double precision.
    expect(result.varPercent / sigma).toBeCloseTo(z, 8);
    expect(result.varPercent).toBeCloseTo(0.0173383, 6);
    expectConsistentUnits(result);
  });

  it('applies the closed-form normal Expected Shortfall', () => {
    const sigma = sd(SYMMETRIC);
    const z = 1.6448536269514722;
    const result = parametricVaR(SYMMETRIC, 0.95, 1, 1_000_000);

    // ES = sigma * phi(z) / (1 - alpha)
    expect(result.esPercent).toBeCloseTo((sigma * phi(z)) / 0.05, 8);
    expect(result.esPercent).toBeGreaterThan(result.varPercent);
  });

  it('subtracts the drift over the horizon', () => {
    const drift = SYMMETRIC.map((value) => value + 0.001);
    const zeroMean = parametricVaR(SYMMETRIC, 0.95, 10, 1_000_000);
    const withDrift = parametricVaR(drift, 0.95, 10, 1_000_000);

    // Same volatility, +10 bp per day: VaR falls by mu * h = 0.001 * 10.
    expect(withDrift.varPercent).toBeCloseTo(zeroMean.varPercent - 0.01, 12);
  });

  it('scales the dispersion with sqrt(h) and never reports a negative loss', () => {
    const oneDay = parametricVaR(SYMMETRIC, 0.95, 1, 1_000_000);
    const tenDay = parametricVaR(SYMMETRIC, 0.95, 10, 1_000_000);

    expect(tenDay.varPercent / oneDay.varPercent).toBeCloseTo(Math.sqrt(10), 10);

    const allPositive = new Array(50).fill(0.002);
    const result = parametricVaR(allPositive, 0.99, 1, 1_000_000);
    expect(result.varPercent).toBe(0); // sigma = 0, positive drift: no downside risk
  });

  it('reports a larger loss at 99% than at 95%', () => {
    const result95 = parametricVaR(SYMMETRIC, 0.95, 1, 1_000_000);
    const result99 = parametricVaR(SYMMETRIC, 0.99, 1, 1_000_000);
    expect(result99.varPercent).toBeCloseTo((2.3263478740408408 / 1.6448536269514722) * result95.varPercent, 10);
  });
});

describe('Monte Carlo VaR', () => {
  it('is reproducible for a fixed seed', () => {
    const first = monteCarloVaR(SYMMETRIC, 0.95, 1, 1_000_000, 5_000, 123);
    const second = monteCarloVaR(SYMMETRIC, 0.95, 1, 1_000_000, 5_000, 123);
    expect(first.varPercent).toBe(second.varPercent);
    expect(first.esPercent).toBe(second.esPercent);
  });

  it('converges to the parametric estimate on normally distributed inputs', () => {
    const parametric = parametricVaR(SYMMETRIC, 0.95, 1, 1_000_000);
    const simulated = monteCarloVaR(SYMMETRIC, 0.95, 1, 1_000_000, 50_000, 7);

    // Sampling error on a 5% quantile with 50,000 paths is ~1% relative.
    expect(Math.abs(simulated.varPercent - parametric.varPercent) / parametric.varPercent).toBeLessThan(0.05);
    expect(simulated.simulations).toBe(50_000);
    expectConsistentUnits(simulated);
  });

  it('produces a larger loss at 99% and over a 10-day horizon', () => {
    const result95 = monteCarloVaR(SYMMETRIC, 0.95, 1, 1_000_000, 20_000, 11);
    const result99 = monteCarloVaR(SYMMETRIC, 0.99, 1, 1_000_000, 20_000, 11);
    const result10d = monteCarloVaR(SYMMETRIC, 0.95, 10, 1_000_000, 20_000, 11);

    expect(result99.varPercent).toBeGreaterThan(result95.varPercent);
    expect(result10d.varPercent).toBeGreaterThan(result95.varPercent);
  });

  it('keeps Expected Shortfall above VaR', () => {
    const result = monteCarloVaR(SYMMETRIC, 0.99, 10, 1_000_000, 20_000, 3);
    expect(result.esPercent).toBeGreaterThanOrEqual(result.varPercent);
  });
});

describe('method dispatcher', () => {
  it('routes each method to its implementation', () => {
    expect(computeVaR('historical', SAMPLE, 0.95, 1, 1_000).method).toBe('historical');
    expect(computeVaR('parametric', SAMPLE, 0.95, 1, 1_000).method).toBe('parametric');
    expect(computeVaR('monteCarlo', SAMPLE, 0.95, 1, 1_000).method).toBe('monteCarlo');
  });

  it('returns the three methods in a stable order for comparison tables', () => {
    const rows = compareVaRMethods(SAMPLE, 0.95, 1, 1_000);
    expect(rows.map((row) => row.method)).toEqual(['historical', 'parametric', 'monteCarlo']);
  });
});
