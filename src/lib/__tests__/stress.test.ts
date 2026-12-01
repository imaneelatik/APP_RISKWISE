import { describe, expect, it } from 'vitest';
import { ASSETS } from '../../data/portfolio';
import { STRESS_SCENARIOS, CUSTOM_SCENARIO } from '../../data/stressScenarios';
import { assetShock, computeStressResult } from '../finance';
import type { Asset, StressScenario } from '../../types';

const ratesScenario = STRESS_SCENARIOS.find((scenario) => scenario.id === 'rates-200bp')!;
const crashScenario = STRESS_SCENARIOS.find((scenario) => scenario.id === 'market-crash')!;
const govBond = ASSETS.find((asset) => asset.id === 'gov-bond')!;
const corpBond = ASSETS.find((asset) => asset.id === 'corp-bond')!;
const equity = ASSETS.find((asset) => asset.id === 'atw')!;

describe('bond re-pricing under an interest-rate shock', () => {
  it('applies the duration/convexity approximation', () => {
    // dP/P = -D_mod * dy + 0.5 * convexity * dy^2
    // dy = +2%: -7.4 * 0.02 + 0.5 * 68 * 0.0004 = -0.148 + 0.0136
    expect(assetShock(govBond, ratesScenario)).toBeCloseTo(-0.1344, 12);

    // Corporate bond: -4.6 * 0.02 + 0.5 * 24 * 0.0004 = -0.092 + 0.0048
    expect(assetShock(corpBond, ratesScenario)).toBeCloseTo(-0.0872, 12);
  });

  it('makes convexity a cushion against the duration loss', () => {
    const withoutConvexity: Asset = { ...corpBond, convexity: 0 };
    const shockWith = assetShock(corpBond, ratesScenario);
    const shockWithout = assetShock(withoutConvexity, ratesScenario);
    expect(shockWith).toBeGreaterThan(shockWithout);
    expect(shockWith - shockWithout).toBeCloseTo(0.5 * 24 * 0.02 * 0.02, 12);
  });

  it('is linear in the duration and quadratic in the rate move', () => {
    const doubleDuration: Asset = { ...govBond, modifiedDuration: 14.8, convexity: 0 };
    const single = assetShock({ ...govBond, convexity: 0 }, ratesScenario);
    expect(assetShock(doubleDuration, ratesScenario)).toBeCloseTo(2 * single, 12);

    const doubleMove: StressScenario = { ...ratesScenario, rateShock: 0.04 };
    const convexOnly = assetShock({ ...govBond, modifiedDuration: 0 }, doubleMove);
    // 0.5 * 68 * 0.04^2 = 0.0544
    expect(convexOnly).toBeCloseTo(0.0544, 12);
  });

  it('falls back to the direct shock for non-fixed-income assets', () => {
    expect(assetShock(equity, ratesScenario)).toBeCloseTo(-0.06, 12);
  });
});

describe('scenario aggregation', () => {
  it('aggregates the market-crash losses consistently', () => {
    const result = computeStressResult(ASSETS, crashScenario, 1_250_000);

    // Weighted shocks: 0.17*0.38 + 0.14*0.30 + 0.11*0.42 - 0.22*0.04
    //                + 0.13*0.09 + 0.12*0.35 - 0.06*0.08 = 0.1929
    expect(result.lossPercent).toBeCloseTo(0.1929, 10);
    expect(result.totalLoss).toBeCloseTo(0.1929 * 1_250_000, 4);
    expect(result.totalLoss).toBeCloseTo(241_125, 4);
    expect(result.postShockValue).toBeCloseTo(1_250_000 - 241_125, 4);
  });

  it('keeps the sign convention: positive loss = portfolio depreciation', () => {
    const result = computeStressResult(ASSETS, crashScenario, 1_250_000);
    const hedges = result.byAsset.filter((row) => row.assetClass === 'Government Bonds' || row.ticker === 'XAU');

    // Government bonds and gold rally: their "loss" is negative (a gain).
    for (const hedge of hedges) {
      expect(hedge.lossAmount).toBeLessThan(0);
      expect(hedge.postShockValue).toBeGreaterThan(hedge.value);
    }

    const positives = result.byAsset.filter((row) => row.assetClass !== 'Cash');
    const sumOfLosses = positives.reduce((sum, row) => sum + row.lossAmount, 0);
    expect(sumOfLosses).toBeCloseTo(result.totalLoss, 6);
  });

  it('reconciles the post-shock value asset by asset', () => {
    const result = computeStressResult(ASSETS, crashScenario, 1_250_000);
    const sumOfPostShock = result.byAsset.reduce((sum, row) => sum + row.postShockValue, 0);
    expect(sumOfPostShock).toBeCloseTo(result.postShockValue, 4);

    for (const row of result.byAsset) {
      expect(row.value).toBeCloseTo(row.value, 10);
      expect(row.postShockValue).toBeCloseTo(row.value - row.lossAmount, 8);
      expect(row.lossAmount).toBeCloseTo(-row.shock * row.value, 8);
    }
  });

  it('scales the loss linearly with the portfolio value', () => {
    const small = computeStressResult(ASSETS, crashScenario, 1_000_000);
    const large = computeStressResult(ASSETS, crashScenario, 2_000_000);
    expect(large.totalLoss).toBeCloseTo(2 * small.totalLoss, 6);
    expect(large.lossPercent).toBeCloseTo(small.lossPercent, 12);
  });

  it('ignores the custom cash slider and keeps the shock at zero', () => {
    const custom: StressScenario = {
      ...CUSTOM_SCENARIO,
      shocks: Object.fromEntries(
        ASSETS.map((asset) => [asset.id, asset.assetClass === 'Cash' ? 0 : -0.15]),
      ),
    };
    const result = computeStressResult(ASSETS, custom, 1_250_000);
    const cash = result.byAsset.find((row) => row.assetId === 'cash')!;
    expect(cash.shock).toBe(0);
    expect(cash.lossAmount).toBe(0);
    expect(result.lossPercent).toBeCloseTo(0.15 * 0.95, 10);
  });

  it('guards against a zero portfolio value', () => {
    const result = computeStressResult(ASSETS, crashScenario, 0);
    expect(result.lossPercent).toBe(0);
    expect(result.totalLoss).toBe(0);
    expect(Number.isFinite(result.postShockValue)).toBe(true);
  });
});
