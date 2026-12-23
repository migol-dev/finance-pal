export function fmt(n: number): string {
  const safe = !Number.isFinite(n) || Math.abs(n) < 0.5 ? 0 : n;
  return safe.toLocaleString("es-MX", { style: "currency", currency: "MXN", maximumFractionDigits: 0 });
}

export function fmt2(n: number): string {
  const safe = !Number.isFinite(n) || Math.abs(n) < 0.005 ? 0 : n;
  return safe.toLocaleString("es-MX", { style: "currency", currency: "MXN" });
}

/** Format a date as dd/mm/yyyy (local) with safety check against Invalid Date */
export function fmtDate(d: string | Date | null | undefined): string {
  if (!d) return "—";
  const dt = typeof d === "string" ? parseDateLocal(d) : d;
  if (!dt || isNaN(dt.getTime())) return "—";
  const dd = String(dt.getDate()).padStart(2, "0");
  const mm = String(dt.getMonth() + 1).padStart(2, "0");
  const yyyy = String(dt.getFullYear());
  return `${dd}/${mm}/${yyyy}`;
}

/**
 * Robustly parse a goal deadline string into a local Date at 12:00:00.
 * Handles bare YYYY-MM-DD as well as full ISO strings (e.g. 2026-05-10T00:00:00.000Z).
 * Returns null if deadline is missing or invalid.
 */
export function parseGoalDeadline(deadline?: string | null): Date | null {
  if (!deadline || typeof deadline !== "string") return null;
  const cleanDate = deadline.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanDate)) {
    const fallback = new Date(deadline);
    return isNaN(fallback.getTime()) ? null : fallback;
  }
  const dt = parseDateLocal(`${cleanDate}T12:00:00`);
  return isNaN(dt.getTime()) ? null : dt;
}

/**
 * Parse a stored date into a local `Date` object in a robust way.
 * - If the string includes a time component (`T` / `Z`), parse as an instant
 *   so local fields reflect the actual wall-clock date.
 * - If it's a date-only `YYYY-MM-DD`, construct with `new Date(year, month-1, day)`
 *   to avoid the inconsistent UTC parsing of bare date strings.
 */
export function parseDateLocal(d: string | Date): Date {
  if (d instanceof Date) return d;
  if (typeof d !== "string") return new Date(d);
  // If there's a time component, let Date parse the instant (so local fields are correct)
  if (d.includes("T") || d.includes("Z")) return new Date(d);
  const m = d.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (m) return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return new Date(d);
}

export function startOfDay(d: Date): Date {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

export function daysBetween(a: Date, b: Date): number {
  return Math.max(0, Math.round((startOfDay(b).getTime() - startOfDay(a).getTime()) / 86400000));
}

/** Formats and sanitizes changeLog entry labels, ensuring transfers are displayed as traspaso. */
export function formatChangeLogLabel(label: string): string {
  if (/^Agregó gasto "(.*traspaso.*)"$/i.test(label) || /^Agregó gasto "(.*transferencia.*)"$/i.test(label)) {
    return label.replace(/^Agregó gasto /i, "Agregó traspaso ");
  }
  return label;
}
