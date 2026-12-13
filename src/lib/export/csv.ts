import { parseDateLocal } from "@/lib/finance/date";

export const UTF8_BOM = "\uFEFF";

export type CsvCell = string | number | boolean | null | undefined;

const FORMULA_TRIGGER_RE = /^[=+\-@\t\r]/;

/**
 * Neutralizes spreadsheet formula injection (OWASP CSV Injection) on untrusted string cells.
 * Handles leading whitespace before dangerous characters (=, +, -, @, tab, CR).
 */
export function neutralizeFormulaString(raw: string): string {
  if (!raw) return "";
  const trimmedStart = raw.trimStart();
  if (FORMULA_TRIGGER_RE.test(raw) || FORMULA_TRIGGER_RE.test(trimmedStart)) {
    return `'${raw}`;
  }
  return raw;
}

/**
 * Formats a single cell per RFC 4180 while neutralizing formula injection on strings.
 */
export function escapeCsvCell(value: CsvCell): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "number") {
    return Number.isFinite(value) ? String(value) : "";
  }
  if (typeof value === "boolean") {
    return value ? "true" : "false";
  }
  const safe = neutralizeFormulaString(String(value));
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

/**
 * Builds an RFC 4180 CSV string with CRLF line endings and optional UTF-8 BOM (default true).
 */
export function buildCsv(
  headers: string[],
  rows: CsvCell[][],
  options?: { bom?: boolean }
): string {
  const bom = options?.bom === false ? "" : UTF8_BOM;
  const headerLine = headers.map((h) => escapeCsvCell(h)).join(",");
  const dataLines = rows.map((row) => row.map((cell) => escapeCsvCell(cell)).join(","));
  return `${bom}${[headerLine, ...dataLines].join("\r\n")}`;
}

/**
 * Formats a date string into strict ISO YYYY-MM-DD in local calendar coordinates.
 */
export function formatIsoDate(dateStr?: string): string {
  if (!dateStr) return "";
  const dt = parseDateLocal(dateStr);
  if (Number.isNaN(dt.getTime())) return "";
  const yyyy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, "0");
  const dd = String(dt.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

/**
 * Formats a monetary value with fixed 2-decimal dot notation for spreadsheets.
 */
export function formatCsvAmount(amount: number): string {
  if (!Number.isFinite(amount)) return "0.00";
  return amount.toFixed(2);
}
