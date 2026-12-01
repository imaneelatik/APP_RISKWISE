import { describe, expect, it } from 'vitest';
import {
  annualizedVolatility,
  chiSquare1PValue,
  erfc,
  maximum,
  mean,
  minimum,
  normalInverseCdf,
  normalPdf,
  quantile,
  sampleStdDev,
} from '../finance';

/**
 * Reference values for the standard normal distribution were taken from
 * standard statistical tables (Abramowitz & Stegun / scipy.stats.norm.ppf).
 */
describe('descriptive statistics', () => {
  it('computes the arithmetic mean', () => {
    expect(mean([1, 2, 3, 4])).toBe(2.5);
    expect(mean([])).toBe(0);
    expect(mean([0.5])).toBe(0.5);
  });

  it('computes the sample standard deviation with n - 1', () => {
    // mean = 2.5; squared deviations = 5; 5 / (4 - 1) = 1.6666...
    expect(sampleStdDev([1, 2, 3, 4])).toBeCloseTo(Math.sqrt(5 / 3), 12);
    expect(sampleStdDev([7])).toBe(0);
    expect(sampleStdDev([])).toBe(0);
  });

  it('annualises volatility with sqrt(252)', () => {
    const returns = [0.01, -0.01, 0.01, -0.01];
    expect(annualizedVolatility(returns)).toBeCloseTo(
      sampleStdDev(returns) * Math.sqrt(252),
      12,
    );
  });

  it('computes type-7 empirical quantiles', () => {
    const values = [1, 2, 3, 4];
    // position = (n - 1) * p
    expect(quantile(values, 0)).toBe(1);
    expect(quantile(values, 1)).toBe(4);
    expect(quantile(values, 0.5)).toBe(2.5);
    expect(quantile(values, 0.25)).toBe(1.75);
    expect(quantile([42], 0.9)).toBe(42);
    expect(quantile([], 0.5)).toBe(0);
  });

  it('reports minimum and maximum', () => {
    expect(minimum([3, -1, 2])).toBe(-1);
    expect(maximum([3, -1, 2])).toBe(3);
    expect(minimum([])).toBe(0);
    expect(maximum([])).toBe(0);
  });
});

describe('normal distribution helpers', () => {
  it('matches published z-scores', () => {
    expect(normalInverseCdf(0.9)).toBeCloseTo(1.2815515655446004, 6);
    expect(normalInverseCdf(0.95)).toBeCloseTo(1.6448536269514722, 6);
    expect(normalInverseCdf(0.975)).toBeCloseTo(1.959963984540054, 6);
    expect(normalInverseCdf(0.99)).toBeCloseTo(2.3263478740408408, 6);
    expect(normalInverseCdf(0.5)).toBeCloseTo(0, 12);
  });

  it('is antisymmetric around the median', () => {
    expect(normalInverseCdf(0.1)).toBeCloseTo(-normalInverseCdf(0.9), 6);
    expect(normalInverseCdf(0.99)).toBeCloseTo(-normalInverseCdf(0.01), 6);
  });

  it('returns infinite bounds outside (0, 1)', () => {
    expect(normalInverseCdf(0)).toBe(Number.NEGATIVE_INFINITY);
    expect(normalInverseCdf(1)).toBe(Number.POSITIVE_INFINITY);
  });

  it('computes the standard normal density', () => {
    expect(normalPdf(0)).toBeCloseTo(0.3989422804014327, 10);
    expect(normalPdf(1)).toBeCloseTo(0.24197072451914337, 10);
  });

  it('computes the complementary error function', () => {
    expect(erfc(0)).toBeCloseTo(1, 6);
    expect(erfc(1)).toBeCloseTo(0.15729920705028513, 6);
    expect(erfc(-1)).toBeCloseTo(2 - erfc(1), 10);
  });

  it('maps a chi-square(1) statistic to its p-value', () => {
    // 3.8414588 is the 95% quantile of chi-square with 1 degree of freedom.
    expect(chiSquare1PValue(0)).toBe(1);
    expect(chiSquare1PValue(3.841458820694124)).toBeCloseTo(0.05, 4);
    expect(chiSquare1PValue(6.634896601021214)).toBeCloseTo(0.01, 4);
    expect(chiSquare1PValue(1)).toBeGreaterThan(chiSquare1PValue(2));
  });
});
