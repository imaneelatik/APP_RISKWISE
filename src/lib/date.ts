/** Date helpers specific to chart axes. */

/** "2026-11-13" → "Nov 26" (used on 2–3 year axes). */
export function formatShortMonthYear(isoDate: string): string {
  const date = new Date(`${isoDate}T00:00:00Z`);
  return date.toLocaleDateString('en-GB', {
    month: 'short',
    year: '2-digit',
    timeZone: 'UTC',
  });
}

/** "2026-11-13" → "13 Nov" (used on shorter axes). */
export function formatDayMonth(isoDate: string): string {
  const date = new Date(`${isoDate}T00:00:00Z`);
  return date.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    timeZone: 'UTC',
  });
}
