export type BudgetPeriod = "monthly";

export type BudgetStatus = "ok" | "warning" | "exceeded";

export const DEFAULT_BUDGET_THRESHOLDS: readonly number[] = [80, 100];

export interface Budget {
  id: string;
  category: string;
  /** Monthly spending limit (> 0). */
  amount: number;
  period: BudgetPeriod;
  /** Percentage thresholds (default [80, 100]). */
  alertThresholds: number[];
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface BudgetProgress {
  budget: Budget;
  spent: number;
  remaining: number;
  pct: number;
  status: BudgetStatus;
  projectedEom?: number;
  isOrphanCategory?: boolean;
  crossedThreshold?: number;
}
