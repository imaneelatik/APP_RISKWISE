import { describe, expect, it } from 'vitest';
import {
  formatCompactMAD,
  formatDate,
  formatMAD,
  formatPercent,
  formatPercentPoints,
  formatSignedMAD,
  formatSignedPercentPoints,
} from '../format';

describe('formatting helpers keep the unit conventions explicit', () => {
  it('formats decimals as percentages', () => {
    expect(formatPercent(0.0105, 2)).toBe('1.05%');
    expect(formatPercent(0.103378, 1)).toBe('10.3%');
    expect(formatPercent(-0.02, 2)).toBe('-2.00%');
    expect(formatPercent(0, 2)).toBe('0.00%');
  });

  it('formats percentage points that are already multiplied by 100', () => {
    expect(formatPercentPoints(1.05, 2)).toBe('1.05%');
    expect(formatSignedPercentPoints(18.96, 2)).toBe('+18.96%');
    expect(formatSignedPercentPoints(-3.1, 1)).toBe('-3.1%');
  });

  it('formats MAD amounts with the currency prefix', () => {
    expect(formatMAD(1_250_000)).toBe('MAD 1,250,000');
    expect(formatMAD(13_135.48, 2)).toBe('MAD 13,135.48');
    expect(formatCompactMAD(1_250_000)).toBe('MAD 1.25M');
    expect(formatCompactMAD(80_750)).toBe('MAD 80.8K');
    expect(formatCompactMAD(412)).toBe('MAD 412');
  });

  it('formats signed amounts', () => {
    expect(formatSignedMAD(4_120)).toBe('+MAD 4,120');
    expect(formatSignedMAD(-28_068)).toBe('-MAD 28,068');
    expect(formatSignedMAD(0)).toBe('MAD 0');
  });

  it('formats ISO dates in a stable timezone', () => {
    expect(formatDate('2026-11-13')).toBe('13 Nov 2026');
    expect(formatDate('2023-12-22')).toBe('22 Dec 2023');
  });
});
