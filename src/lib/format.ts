/**
 * Number and date formatting helpers.
 * The portfolio currency is the Moroccan dirham (MAD).
 */

const numberFormatter = new Intl.NumberFormat('en-US', {
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

const decimalFormatter = new Intl.NumberFormat('en-US', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** Full currency amount, e.g. "MAD 1,250,000". */
export function formatMAD(value: number, decimals = 0): string {
  const formatter =
    decimals === 0
      ? numberFormatter
      : new Intl.NumberFormat('en-US', {
          minimumFractionDigits: decimals,
          maximumFractionDigits: decimals,
        });
  return `MAD ${formatter.format(value)}`;
}

/** Compact currency amount, e.g. "MAD 1.25M". */
export function formatCompactMAD(value: number): string {
  const absolute = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  if (absolute >= 1_000_000) return `${sign}MAD ${(absolute / 1_000_000).toFixed(2)}M`;
  if (absolute >= 1_000) return `${sign}MAD ${(absolute / 1_000).toFixed(1)}K`;
  return `${sign}MAD ${absolute.toFixed(0)}`;
}

/** Percentage from a decimal value: 0.0432 → "4.32%". */
export function formatPercent(value: number, decimals = 2): string {
  return `${(value * 100).toFixed(decimals)}%`;
}

/** Percentage that already is expressed in percent: 4.32 → "4.32%". */
export function formatPercentPoints(value: number, decimals = 2): string {
  return `${value.toFixed(decimals)}%`;
}

/** Signed currency amount, e.g. "+MAD 4,120". */
export function formatSignedMAD(value: number): string {
  const sign = value > 0 ? '+' : value < 0 ? '-' : '';
  return `${sign}MAD ${numberFormatter.format(Math.abs(value))}`;
}

/** Signed percentage that already is expressed in percent. */
export function formatSignedPercentPoints(value: number, decimals = 2): string {
  const sign = value > 0 ? '+' : '';
  return `${sign}${value.toFixed(decimals)}%`;
}

/** "2026-11-13" → "13 Nov 2026". */
export function formatDate(isoDate: string): string {
  const date = new Date(`${isoDate}T00:00:00Z`);
  return date.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export function formatDateShort(isoDate: string): string {
  const date = new Date(`${isoDate}T00:00:00Z`);
  return date.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    timeZone: 'UTC',
  });
}

export function formatDecimal(value: number, decimals = 2): string {
  return value.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}
