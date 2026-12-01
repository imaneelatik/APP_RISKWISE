import { describe, expect, it } from 'vitest';
import { ASSETS, BASE_PORTFOLIO_VALUE, TOTAL_WEIGHT } from '../../data/portfolio';
import { SIMULATED_PERIOD, SIMULATION_SEED, simulatedMarket } from '../../data/marketData';
import { annualizedVolatility, historicalVaR } from '../finance';

describe('simulated market data', () => {
  it('is clearly labelled as reproducible simulated data', () => {
    expect(SIMULATION_SEED).toBe(20260517);
    expect(SIMULATED_PERIOD.observations).toBe(756);
    expect(SIMULATED_PERIOD.start).toBe('2023-12-22');
    expect(SIMULATED_PERIOD.end).toBe('2026-11-13');
  });

  it('covers 756 business days in chronological order', () => {
    const { dates } = simulatedMarket;
    expect(dates).toHaveLength(756);
    expect(new Set(dates).size).toBe(756);

    for (let index = 0; index < dates.length; index += 1) {
      const date = new Date(`${dates[index]}T00:00:00Z`);
      const day = date.getUTCDay();
      expect(day).toBeGreaterThan(0);
      expect(day).toBeLessThan(6);
      if (index > 0) expect(dates[index] > dates[index - 1]).toBe(true);
    }
  });

  it('produces finite returns for every asset and the portfolio', () => {
    const series = [simulatedMarket.portfolioReturns, ...Object.values(simulatedMarket.assetReturns)];
    for (const returns of series) {
      expect(returns).toHaveLength(756);
      for (const value of returns) {
        expect(Number.isFinite(value)).toBe(true);
        expect(Math.abs(value)).toBeLessThan(0.2); // no absurd daily moves
      }
    }
  });

  it('builds portfolio returns as the weighted sum of asset returns', () => {
    const { portfolioReturns, assetReturns } = simulatedMarket;
    for (let index = 0; index < portfolioReturns.length; index += 1) {
      const expected = ASSETS.reduce(
        (total, asset) => total + asset.weight * assetReturns[asset.id][index],
        0,
      );
      expect(portfolioReturns[index]).toBeCloseTo(expected, 12);
    }
  });

  it('ends the equity curve at the reference portfolio value', () => {
    const { portfolioValues, portfolioReturns } = simulatedMarket;
    expect(portfolioValues).toHaveLength(756);
    expect(portfolioValues[portfolioValues.length - 1]).toBeCloseTo(BASE_PORTFOLIO_VALUE, 6);

    // Every daily change must equal the corresponding simulated return.
    for (let index = 1; index < portfolioValues.length; index += 1) {
      const realised = portfolioValues[index] / portfolioValues[index - 1] - 1;
      expect(realised).toBeCloseTo(portfolioReturns[index], 10);
    }
  });

  it('is calibrated to the intended market drift and volatility', () => {
    expect(annualizedVolatility(simulatedMarket.marketReturns)).toBeCloseTo(0.16, 3);
    const average = simulatedMarket.marketReturns.reduce((sum, value) => sum + value, 0) / 756;
    expect(average * 252).toBeCloseTo(0.14, 3);
  });

  it('produces a portfolio volatility below the equity volatility (diversification)', () => {
    const portfolioVol = annualizedVolatility(simulatedMarket.portfolioReturns);
    const equityVol = annualizedVolatility(simulatedMarket.assetReturns.atw);
    expect(portfolioVol).toBeLessThan(equityVol);
    expect(portfolioVol).toBeGreaterThan(0.05);
  });

  it('has fat left tails compared with a normal distribution of the same volatility', () => {
    const returns = simulatedMarket.portfolioReturns;
    const historical = historicalVaR(returns, 0.99, 1, 1_000_000);
    const sigma = historical.dailyVolatility;
    const normal99 = 2.3263478740408408 * sigma;

    // The simulation injects negative jumps, so the empirical 99% quantile
    // must sit further in the tail than the normal approximation.
    expect(historical.varPercent).toBeGreaterThan(normal99);
  });

  it('has weights that add up to the invested portfolio', () => {
    expect(TOTAL_WEIGHT).toBeCloseTo(1, 12);
  });
});
