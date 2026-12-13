import { parseDateLocal } from "@/lib/finance/date";
import type { Transaction } from "@/lib/finance/types";
import { projectEndOfMonthSpend } from "./projection";
import { evaluateBudgetStatus, normalizeAlertThresholds } from "./status";
import type { Budget, BudgetProgress, BudgetStatus } from "./types";

export interface BudgetCalcOptions {
  year: number;
  month: number;
  now?: Date;
  knownCategories?: ReadonlySet<string> | string[];
  accountIds?: ReadonlySet<string> | string[];
}

const STATUS_PRIORITY: Record<BudgetStatus, number> = {
  exceeded: 0,
  warning: 1,
  ok: 2,
};

export function toCents(amount: number): number {
  if (!Number.isFinite(amount)) return 0;
  return Math.round(amount * 100);
}

export function fromCents(cents: number): number {
  return Math.round(cents) / 100;
}

export function normalizeCategoryKey(category: string): string {
  return category.trim().toLocaleLowerCase("es-MX");
}

function toSet(input?: ReadonlySet<string> | string[]): Set<string> | null {
  if (!input) return null;
  if (input instanceof Set) return new Set(input);
  return new Set(input);
}

function isCountableExpense(
  tx: Transaction,
  year: number,
  month: number,
  targetCategoryKey: string,
  accountIdSet: Set<string> | null,
): boolean {
  if (tx.type !== "expense") return false;
  if (tx.transferToAccountId && (!accountIdSet || accountIdSet.has(tx.transferToAccountId))) {
    return false;
  }
  const dt = parseDateLocal(tx.date);
  if (Number.isNaN(dt.getTime())) return false;
  if (dt.getFullYear() !== year || dt.getMonth() !== month) return false;
  return normalizeCategoryKey(tx.category) === targetCategoryKey;
}

/** Computes spent amount in integer cents for a single category & local calendar month. */
export function computeCategorySpentCentsForMonth(
  transactions: Transaction[],
  category: string,
  year: number,
  month: number,
  accountIds?: ReadonlySet<string> | string[],
): number {
  const targetKey = normalizeCategoryKey(category);
  const accountIdSet = toSet(accountIds);
  let totalCents = 0;

  for (const tx of transactions) {
    if (isCountableExpense(tx, year, month, targetKey, accountIdSet)) {
      totalCents += Math.max(0, toCents(tx.amount));
    }
  }
  return totalCents;
}

export function computeCategorySpentForMonth(
  transactions: Transaction[],
  category: string,
  year: number,
  month: number,
  accountIds?: ReadonlySet<string> | string[],
): number {
  return fromCents(
    computeCategorySpentCentsForMonth(transactions, category, year, month, accountIds),
  );
}

function isCategoryOrphan(
  category: string,
  knownCategories?: ReadonlySet<string> | string[],
): boolean {
  if (!knownCategories) return false;
  const targetKey = normalizeCategoryKey(category);
  for (const known of knownCategories) {
    if (normalizeCategoryKey(known) === targetKey) return false;
  }
  return true;
}

export function computeBudgetProgress(
  budget: Budget,
  transactions: Transaction[],
  options: BudgetCalcOptions,
): BudgetProgress {
  const limitCents = Math.max(1, toCents(budget.amount));
  const spentCents = computeCategorySpentCentsForMonth(
    transactions,
    budget.category,
    options.year,
    options.month,
    options.accountIds,
  );
  const remainingCents = limitCents - spentCents;
  const pct = Math.round((spentCents / limitCents) * 1000) / 10;
  const thresholds = normalizeAlertThresholds(budget.alertThresholds);
  const { status, crossedThreshold } = evaluateBudgetStatus(pct, thresholds);

  return {
    budget,
    spent: fromCents(spentCents),
    remaining: fromCents(remainingCents),
    pct,
    status,
    projectedEom: projectEndOfMonthSpend(spentCents, options.year, options.month, options.now),
    isOrphanCategory: isCategoryOrphan(budget.category, options.knownCategories),
    crossedThreshold,
  };
}

export function computeAllBudgetProgress(
  budgets: Budget[],
  transactions: Transaction[],
  options: BudgetCalcOptions,
  includeArchived = false,
): BudgetProgress[] {
  const list = includeArchived ? budgets : budgets.filter((b) => !b.archived);
  return list
    .map((b) => computeBudgetProgress(b, transactions, options))
    .sort((a, b) => {
      const rank = STATUS_PRIORITY[a.status] - STATUS_PRIORITY[b.status];
      return rank !== 0 ? rank : b.pct - a.pct;
    });
}
