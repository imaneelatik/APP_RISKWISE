import { describe, expect, it } from 'vitest';
import { binomialConfidenceInterval, quantile, runBacktest } from '../finance';

const dates = (count: number) =>
  Array.from({ length: count }, (_, index) => `2026-01-${String((index % 28) + 1).padStart(2, '0')}`);

/** 300 returns: 250 in-sample zeros followed by 50 out-of-sample days. */
function seriesWithViolations() {
  const returns = new Array(300).fill(0);
  returns[252] = -0.03; // violation: forecast VaR is 0 on a flat window
  returns[255] = -0.04; // violation
  returns[270] = 0.02;
  returns[280] = -0.001; // smaller than a zero VaR? no: any loss breaches a 0% VaR
  return returns;
}

describe('rolling-window VaR backtest', () => {
  it('produces one out-of-sample observation per day after the estimation window', () => {
    const result = runBacktest(seriesWithViolations(), dates(300), 0.95, 1_000_000, 250);
    expect(result.observations).toBe(50);
    expect(result.points).toHaveLength(50);
    expect(result.points[0].index).toBe(250);
    expect(result.expectedRate).toBeCloseTo(0.05, 12);
    expect(result.window).toBe(250);
  });

  it('forecasts with the previous window only', () => {
    const returns = seriesWithViolations();
    const result = runBacktest(returns, dates(300), 0.95, 1_000_000, 250);
    const expectedVar = Math.max(0, -quantile(returns.slice(0, 250), 0.05));
    expect(result.points[0].varPercent).toBeCloseTo(expectedVar, 12);
  });

  it('counts a violation only when the loss strictly exceeds VaR', () => {
    const returns = seriesWithViolations();
    const result = runBacktest(returns, dates(300), 0.95, 1_000_000, 250);

    // The flat estimation window gives VaR = 0, so all three losses are breaches
    // and positive days are not.
    expect(result.violations).toBe(3);
    expect(result.violationRate).toBeCloseTo(3 / 50, 12);

    const breaches = result.points.filter((point) => point.violation);
    expect(breaches.map((point) => point.actualReturn)).toEqual([-0.03, -0.04, -0.001]);
  });

  it('does not flag a return exactly equal to the VaR threshold', () => {
    const returns = new Array(300).fill(0);
    returns[299] = 0; // equals -VaR when VaR is zero
    const result = runBacktest(returns, dates(300), 0.95, 1_000_000, 250);
    expect(result.violations).toBe(0);
  });

  it('has no look-ahead bias: later data cannot change earlier forecasts', () => {
    const original = seriesWithViolations();
    const mutated = [...original];
    mutated[mutated.length - 1] = -0.25;

    const base = runBacktest(original, dates(300), 0.95, 1_000_000, 250);
    const changed = runBacktest(mutated, dates(300), 0.95, 1_000_000, 250);

    for (let index = 0; index < base.points.length - 1; index += 1) {
      expect(changed.points[index].varPercent).toBeCloseTo(base.points[index].varPercent, 14);
      expect(changed.points[index].violation).toBe(base.points[index].violation);
    }
    expect(changed.points[changed.points.length - 1].actualReturn).toBe(-0.25);
  });

  it('computes P&L in currency from the return and portfolio value', () => {
    const result = runBacktest(seriesWithViolations(), dates(300), 0.95, 2_000_000, 250);
    for (const point of result.points) {
      expect(point.actualPnL).toBeCloseTo(point.actualReturn * 2_000_000, 6);
      expect(point.varAmount).toBeCloseTo(point.varPercent * 2_000_000, 6);
    }
  });

  it('computes the Kupiec LR statistic with the standard formula', () => {
    const result = runBacktest(seriesWithViolations(), dates(300), 0.95, 1_000_000, 250);
    const n = 50;
    const x = 3;
    const p = 0.05;
    const observed = x / n;

    const logNull = (n - x) * Math.log(1 - p) + x * Math.log(p);
    const logAlternative = (n - x) * Math.log(1 - observed) + x * Math.log(observed);
    const expectedLR = -2 * (logNull - logAlternative);

    expect(result.kupiecLR).toBeCloseTo(expectedLR, 10);
    expect(result.kupiecPValue).toBeGreaterThan(0);
    expect(result.kupiecPValue).toBeLessThan(1);
    expect(result.verdict).toBe(expectedLR > 3.841458820694124 ? 'fail' : 'pass');
  });

  it('rejects a model when every out-of-sample day is an exception', () => {
    // A zero-length estimation window keeps VaR at 0, so every loss breaches.
    const returns = new Array(10).fill(-0.01);
    const result = runBacktest(returns, dates(10), 0.95, 1_000_000, 0);

    expect(result.violations).toBe(10);
    expect(result.observations).toBe(10);
    expect(result.violationRate).toBe(1);
    expect(result.kupiecLR).toBeCloseTo(-2 * 10 * Math.log(0.05), 10);
    expect(result.kupiecPValue).toBeLessThan(1e-6);
    expect(result.verdict).toBe('fail');
  });

  it('flags an overly conservative model with zero exceptions', () => {
    const returns = new Array(300).fill(0.002);
    const result = runBacktest(returns, dates(300), 0.95, 1_000_000, 250);
    expect(result.violations).toBe(0);
    // Too few exceptions is also a mis-calibration: LR = -2 * n * ln(1 - p).
    expect(result.kupiecLR).toBeCloseTo(-2 * 50 * Math.log(0.95), 10);
    expect(result.kupiecPValue).toBeCloseTo(0.0235, 3);
    expect(result.verdict).toBe('fail');
  });

  it('adapts the expected rate to the confidence level', () => {
    expect(runBacktest(seriesWithViolations(), dates(300), 0.9, 1_000_000, 250).expectedRate).toBeCloseTo(0.1, 12);
    expect(runBacktest(seriesWithViolations(), dates(300), 0.99, 1_000_000, 250).expectedRate).toBeCloseTo(0.01, 12);
  });

  it('handles a window larger than the sample without crashing', () => {
    const result = runBacktest(new Array(20).fill(0.001), dates(20), 0.95, 1_000_000, 250);
    expect(result.observations).toBe(1);
    expect(Number.isFinite(result.kupiecLR)).toBe(true);
  });
});

describe('binomial confidence interval for the violation rate', () => {
  it('brackets the expected rate with the normal approximation', () => {
    const { lower, upper } = binomialConfidenceInterval(26, 506, 0.95);
    // 26/506 = 5.14%; se = sqrt(0.0514 * 0.9486 / 506) = 0.0098
    expect(lower).toBeCloseTo(0.0514 - 1.959963984540054 * 0.0098, 3);
    expect(upper).toBeCloseTo(0.0514 + 1.959963984540054 * 0.0098, 3);
    expect(lower).toBeLessThan(0.05);
  });

  it('stays inside [0, 1] at the boundaries', () => {
    expect(binomialConfidenceInterval(0, 50, 0.95).lower).toBe(0);
    expect(binomialConfidenceInterval(50, 50, 0.95).upper).toBe(1);
    expect(binomialConfidenceInterval(0, 0, 0.95)).toEqual({ lower: 0, upper: 1 });
  });
});
