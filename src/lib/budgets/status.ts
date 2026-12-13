import { BudgetStatus, DEFAULT_BUDGET_THRESHOLDS } from "./types";

/**
 * Normalizes threshold percentages to sorted unique integers in [1, 500].
 * Falls back to [80, 100] when empty or invalid.
 */
export function normalizeAlertThresholds(raw?: number[]): number[] {
  if (!Array.isArray(raw)) return [...DEFAULT_BUDGET_THRESHOLDS];
  const valid = raw
    .filter((n) => typeof n === "number" && Number.isFinite(n))
    .map((n) => Math.round(n))
    .filter((n) => n >= 1 && n <= 500);
  if (valid.length === 0) return [...DEFAULT_BUDGET_THRESHOLDS];
  return Array.from(new Set(valid)).sort((a, b) => a - b);
}

/**
 * Resolves budget status and the highest crossed threshold for a usage percentage.
 */
export function evaluateBudgetStatus(
  pct: number,
  thresholds: number[],
): { status: BudgetStatus; crossedThreshold?: number } {
  const normalized = normalizeAlertThresholds(thresholds);
  const crossed = normalized.filter((t) => pct >= t);
  const highestCrossed = crossed.length > 0 ? crossed[crossed.length - 1] : undefined;

  if (pct >= 100 || normalized.some((t) => t >= 100 && pct >= t)) {
    return { status: "exceeded", crossedThreshold: highestCrossed };
  }

  const warnThresholds = normalized.filter((t) => t < 100);
  if (warnThresholds.some((t) => pct >= t)) {
    return { status: "warning", crossedThreshold: highestCrossed };
  }

  return { status: "ok", crossedThreshold: highestCrossed };
}
