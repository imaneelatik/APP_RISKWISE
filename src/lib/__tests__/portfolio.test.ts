import { describe, expect, it } from 'vitest';
import { ASSETS, RISK_FREE_RATE, TOTAL_WEIGHT } from '../../data/portfolio';
import {
  annualizedReturn,
  assessRisk,
  buildHistogram,
  herfindahlIndex,
  maxDrawdown,
  performanceSeries,
  sharpeRatio,
} from '../finance';

describe('portfolio performance measures', () => {
  it('computes the maximum peak-to-trough drawdown as a positive magnitude', () => {
    expect(maxDrawdown([100, 120, 90, 110])).toBeCloseTo(0.25, 12);
    expect(maxDrawdown([100, 110, 120])).toBe(0);
    expect(maxDrawdown([100])).toBe(0);
    expect(maxDrawdown([])).toBe(0);
  });

  it('measures drawdown from the running peak, not from the first value', () => {
    // Peak is 200 after the first value; trough 150 => 25%.
    expect(maxDrawdown([100, 200, 150])).toBeCloseTo(0.25, 12);
  });

  it('annualises the geometric return of the equity curve', () => {
    const values = Array.from({ length: 253 }, (_, index) => 100 * Math.pow(1.1, index / 252));
    expect(annualizedReturn(values)).toBeCloseTo(0.1, 10);
    expect(annualizedReturn([100])).toBe(0);
    expect(annualizedReturn([])).toBe(0);
  });

  it('computes the Sharpe ratio with the risk-free rate', () => {
    expect(sharpeRatio(0.08, 0.1, 0.025)).toBeCloseTo(0.55, 12);
    expect(sharpeRatio(0.08, 0, 0.025)).toBe(0);
    expect(sharpeRatio(0.02, 0.1, RISK_FREE_RATE)).toBeCloseTo(-0.05, 12);
  });

  it('computes the Herfindahl-Hirschman index', () => {
    expect(herfindahlIndex([])).toBe(0);
    expect(
      herfindahlIndex([
        { weight: 0.5 } as (typeof ASSETS)[number],
        { weight: 0.5 } as (typeof ASSETS)[number],
      ]),
    ).toBeCloseTo(0.5, 12);

    // The illustrative portfolio: sum of squared weights.
    expect(herfindahlIndex(ASSETS)).toBeCloseTo(0.1464, 10);
    // HHI of 8 equal weights would be 1/8 = 0.125.
    expect(herfindahlIndex(ASSETS)).toBeGreaterThan(1 / ASSETS.length);
  });
});

describe('portfolio weights', () => {
  it('sums to 100%', () => {
    expect(TOTAL_WEIGHT).toBeCloseTo(1, 12);
  });

  it('has strictly positive weights', () => {
    for (const asset of ASSETS) {
      expect(asset.weight).toBeGreaterThan(0);
    }
  });
});

describe('composite risk score', () => {
  it('stays within 0-100 and reports a matching level', () => {
    const cases = [
      [0.05, 0.005, 0.05, 0.12],
      [0.1034, 0.0105, 0.1631, 0.1464],
      [0.45, 0.06, 0.6, 0.9],
    ];

    for (const [vol, var95, drawdown, hhi] of cases) {
      const risk = assessRisk(vol, var95, drawdown, hhi);
      expect(risk.score).toBeGreaterThanOrEqual(0);
      expect(risk.score).toBeLessThanOrEqual(100);
      expect(['Low', 'Moderate', 'High', 'Very High']).toContain(risk.level);
      expect(risk.factors).toHaveLength(4);
      expect(risk.factors.reduce((sum, factor) => sum + factor.score, 0)).toBeGreaterThanOrEqual(0);
    }
  });

  it('increases with volatility, VaR, drawdown and concentration', () => {
    const base = assessRisk(0.1, 0.01, 0.15, 0.14);
    expect(assessRisk(0.2, 0.01, 0.15, 0.14).score).toBeGreaterThan(base.score);
    expect(assessRisk(0.1, 0.03, 0.15, 0.14).score).toBeGreaterThan(base.score);
    expect(assessRisk(0.1, 0.01, 0.3, 0.14).score).toBeGreaterThan(base.score);
    expect(assessRisk(0.1, 0.01, 0.15, 0.3).score).toBeGreaterThan(base.score);
  });

  it('reproduces the illustrative portfolio score of 35', () => {
    const risk = assessRisk(0.10337857615945485, 0.010508387621070262, 0.16309405549082867, 0.1464);
    expect(risk.score).toBe(35);
    expect(risk.level).toBe('Moderate');
  });
});

describe('chart data helpers', () => {
  it('builds a histogram whose counts add up to the sample size', () => {
    const returns = [-0.02, -0.01, 0, 0.01, 0.02, 0.015, -0.005];
    const bins = buildHistogram(returns, 10);

    expect(bins).toHaveLength(10);
    expect(bins.reduce((sum, bin) => sum + bin.count, 0)).toBe(returns.length);
    expect(bins[0].from).toBeCloseTo(-0.02, 12);
    expect(bins[0].count).toBe(1);
    expect(bins[bins.length - 1].to).toBeCloseTo(0.02, 12);
    expect(bins[bins.length - 1].count).toBe(1);
    for (const bin of bins) {
      expect(bin.mid).toBeCloseTo((bin.from + bin.to) / 2, 12);
      expect(bin.to).toBeGreaterThan(bin.from);
    }
  });

  it('handles a degenerate distribution', () => {
    const bins = buildHistogram([0, 0, 0], 5);
    expect(bins.reduce((sum, bin) => sum + bin.count, 0)).toBe(3);
    expect(bins.every((bin) => Number.isFinite(bin.from))).toBe(true);
  });

  it('slices the performance series to the requested lookback', () => {
    const dates = ['d1', 'd2', 'd3', 'd4', 'd5'];
    const values = [100, 110, 121, 133.1, 146.41];
    const series = performanceSeries(dates, values, 3);

    expect(series).toHaveLength(3);
    expect(series[0].date).toBe('d3');
    expect(series[0].value).toBe(121);
    expect(series[0].returnSinceStart).toBeCloseTo(0, 12);
    expect(series[2].returnSinceStart).toBeCloseTo((146.41 / 121 - 1) * 100, 10);
  });

  it('handles a lookback longer than the series', () => {
    expect(performanceSeries(['d1'], [100], 252)).toHaveLength(1);
  });
});
