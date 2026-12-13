/**
 * Projects end-of-month spending (in currency units, rounded to 2 decimals)
 * strictly when viewing the current active month.
 */
export function projectEndOfMonthSpend(
  spentCents: number,
  year: number,
  month: number,
  now: Date = new Date(),
): number | undefined {
  if (spentCents <= 0) return undefined;
  if (now.getFullYear() !== year || now.getMonth() !== month) {
    return undefined;
  }

  const dayOfMonth = now.getDate();
  if (dayOfMonth <= 0) return undefined;

  const daysInMonth = new Date(year, month + 1, 0).getDate();
  if (daysInMonth <= 0) return undefined;

  const projectedCents = Math.round((spentCents / dayOfMonth) * daysInMonth);
  return Math.round(projectedCents) / 100;
}
