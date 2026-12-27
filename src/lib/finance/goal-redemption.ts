import {
  formatYearMonth,
  fromCents,
  getEffectiveExpenseCentsForMonth,
  splitInstallmentCents,
  toCents,
  diffMonthsBetweenYearMonths,
} from "../credit/installments";
import { parseDateLocal } from "./date";
import type {
  Account,
  Goal,
  GoalAccountRelease,
  GoalContribution,
  GoalSpendMeta,
  PaymentMethod,
  Transaction,
} from "./types";

export type GoalLifecycleState = "active" | "ready" | "finalized";

export interface GoalFundingPool {
  goalId: string;
  historicalSavedCents: number;
  spentFromGoalCents: number;
  surplusDisposedCents: number;
  availableInGoalCents: number;
  remainingDeductedByAccount: Record<string, number>;
  accountOrder: string[];
  remainingDeductedTotalCents: number;
  remainingManualCents: number;
  linkedExpenses: Transaction[];
}

export interface GoalReleaseAllocation {
  accountReleases: GoalAccountRelease[];
  deductedReleasedCents: number;
  manualConsumedCents: number;
}

export interface BuildGoalSpendMetaInput {
  goal: Goal;
  expenseAmountCents: number;
  payingAccountId?: string;
  transactions: Transaction[];
  accounts: Account[];
  countInBudget?: boolean;
  linkedCardPaymentTxId?: string;
  linkedCardPaymentTxIds?: string[];
  excludeTxId?: string;
}

export interface BuildGoalSpendMetaResult {
  goalMeta: GoalSpendMeta;
  fundedCents: number;
  excessCents: number;
  remainingAfterCents: number;
  deductedReleasedCents: number;
  manualConsumedCents: number;
}

function getFallbackAccountId(accounts: Account[], method?: PaymentMethod): string | undefined {
  const cashAccount = accounts.find((x) => x.type === "cash");
  const bankAccount = accounts.find((x) => x.type === "bank") || cashAccount;
  const firstAccount = accounts.find(
    (x) => x.type !== "credit_card" && x.type !== "investment",
  );
  if (method === "cash") return cashAccount?.id;
  if (method === "transfer" || method === "card") return bankAccount?.id;
  return cashAccount?.id ?? firstAccount?.id;
}

function addToBucket(
  buckets: Record<string, number>,
  order: string[],
  accountId: string,
  deltaCents: number,
): void {
  if (!accountId || deltaCents === 0) return;
  if (!(accountId in buckets)) {
    buckets[accountId] = 0;
    order.push(accountId);
  }
  buckets[accountId] = Math.max(0, buckets[accountId] + deltaCents);
}

function addFromTx(
  tx: Transaction,
  accounts: Account[],
  buckets: Record<string, number>,
  order: string[],
  fallbackDeltaCents?: number,
): number {
  const accountId = tx.accountId ?? getFallbackAccountId(accounts, tx.paymentMethod);
  if (!accountId) return 0;
  const rawCents = fallbackDeltaCents ?? (tx.type === "saving" ? toCents(Math.abs(tx.amount)) : -toCents(Math.abs(tx.amount)));
  addToBucket(buckets, order, accountId, rawCents);
  return rawCents;
}

function matchesLegacyGoalTx(tx: Transaction, goalName: string): boolean {
  if (tx.category !== "Meta") return false;
  if (tx.type !== "saving" && tx.type !== "income") return false;
  const normalizedName = goalName.trim().toLocaleLowerCase("es-MX");
  const normalizedConcept = tx.concept.trim().toLocaleLowerCase("es-MX");
  return (
    normalizedConcept === `aporte ${normalizedName}` ||
    normalizedConcept === `retiro ${normalizedName}`
  );
}

function consumeLegacyContribution(
  contrib: GoalContribution,
  goalName: string,
  legacyTxs: Transaction[],
  usedTxIds: Set<string>,
  accounts: Account[],
  buckets: Record<string, number>,
  order: string[],
): void {
  const contribCents = toCents(Math.abs(contrib.amount));
  const expectedType = contrib.amount >= 0 ? "saving" : "income";
  const match = legacyTxs.find((tx) => {
    if (usedTxIds.has(tx.id) || tx.type !== expectedType) return false;
    if (!matchesLegacyGoalTx(tx, goalName)) return false;
    return toCents(Math.abs(tx.amount)) === contribCents;
  });
  if (!match) return;
  usedTxIds.add(match.id);
  addFromTx(match, accounts, buckets, order, toCents(contrib.amount));
}

function subtractReleases(
  buckets: Record<string, number>,
  releases: GoalAccountRelease[] | undefined,
): void {
  if (!releases) return;
  for (const rel of releases) {
    if (!rel.accountId || rel.cents <= 0) continue;
    if (rel.accountId in buckets) {
      buckets[rel.accountId] = Math.max(0, buckets[rel.accountId] - Math.round(rel.cents));
    }
  }
}

function collectContributionBuckets(
  goal: Goal,
  transactions: Transaction[],
  accounts: Account[],
): { buckets: Record<string, number>; order: string[] } {
  const buckets: Record<string, number> = {};
  const order: string[] = [];
  const txById = new Map(transactions.map((t) => [t.id, t]));
  const usedTxIds = new Set<string>();
  const contribs = goal.contributions ?? [];

  for (const c of contribs) {
    if (c.sourceGoalId) {
      const deducted = Math.max(0, Math.round(c.alreadyDeductedCents ?? 0));
      if (deducted > 0 && c.accountId) {
        addToBucket(buckets, order, c.accountId, deducted);
      }
      continue;
    }
    if (c.txId && txById.has(c.txId)) {
      const linked = txById.get(c.txId)!;
      usedTxIds.add(linked.id);
      addFromTx(linked, accounts, buckets, order, toCents(c.amount));
      continue;
    }
    if (c.accountId) {
      addToBucket(buckets, order, c.accountId, toCents(c.amount));
      continue;
    }
    consumeLegacyContribution(c, goal.name, transactions, usedTxIds, accounts, buckets, order);
  }

  return { buckets, order };
}

function collectLegacyGoalTxFallback(
  goal: Goal,
  transactions: Transaction[],
  accounts: Account[],
  buckets: Record<string, number>,
  order: string[],
): void {
  if ((goal.contributions ?? []).length > 0) return;
  for (const tx of transactions) {
    if (!matchesLegacyGoalTx(tx, goal.name)) continue;
    addFromTx(tx, accounts, buckets, order);
  }
}

function capBucketsToTotal(
  buckets: Record<string, number>,
  order: string[],
  maxTotalCents: number,
): number {
  let remaining = Math.max(0, maxTotalCents);
  let total = 0;
  for (const accId of order) {
    const val = Math.max(0, Math.round(buckets[accId] ?? 0));
    const kept = Math.min(val, remaining);
    buckets[accId] = kept;
    remaining -= kept;
    total += kept;
  }
  return total;
}

export function analyzeGoalFundingPool(
  goal: Goal,
  transactions: Transaction[],
  accounts: Account[],
  excludeTxId?: string,
): GoalFundingPool {
  const historicalSavedCents = Math.max(0, toCents(goal.saved || 0));
  const { buckets, order } = collectContributionBuckets(goal, transactions, accounts);
  collectLegacyGoalTxFallback(goal, transactions, accounts, buckets, order);

  const linkedExpenses = transactions.filter(
    (tx) => tx.id !== excludeTxId && tx.type === "expense" && tx.goalMeta?.goalId === goal.id,
  );

  let spentFromGoalCents = 0;
  for (const tx of linkedExpenses) {
    spentFromGoalCents += Math.max(0, Math.round(tx.goalMeta?.fundedCents ?? 0));
    subtractReleases(buckets, tx.goalMeta?.accountReleases);
  }

  let surplusDisposedCents = 0;
  for (const disp of goal.surplusDispositions ?? []) {
    surplusDisposedCents += Math.max(0, Math.round(disp.amountCents));
    subtractReleases(buckets, disp.accountReleases);
  }

  const availableInGoalCents = Math.max(
    0,
    historicalSavedCents - spentFromGoalCents - surplusDisposedCents,
  );
  const remainingDeductedTotalCents = capBucketsToTotal(buckets, order, availableInGoalCents);
  const remainingManualCents = Math.max(0, availableInGoalCents - remainingDeductedTotalCents);

  return {
    goalId: goal.id,
    historicalSavedCents,
    spentFromGoalCents,
    surplusDisposedCents,
    availableInGoalCents,
    remainingDeductedByAccount: buckets,
    accountOrder: order,
    remainingDeductedTotalCents,
    remainingManualCents,
    linkedExpenses,
  };
}

export function allocateAccountReleases(
  pool: GoalFundingPool,
  requestedCents: number,
  preferredAccountId?: string,
): GoalReleaseAllocation {
  let remaining = Math.max(0, Math.min(Math.round(requestedCents), pool.availableInGoalCents));
  const releases: GoalAccountRelease[] = [];
  let deductedReleasedCents = 0;

  const visitOrder = preferredAccountId
    ? [preferredAccountId, ...pool.accountOrder.filter((id) => id !== preferredAccountId)]
    : pool.accountOrder;

  for (const accId of visitOrder) {
    if (remaining <= 0) break;
    const avail = Math.max(0, Math.round(pool.remainingDeductedByAccount[accId] ?? 0));
    if (avail <= 0) continue;
    const take = Math.min(avail, remaining);
    releases.push({ accountId: accId, cents: take });
    deductedReleasedCents += take;
    remaining -= take;
  }

  return {
    accountReleases: releases,
    deductedReleasedCents,
    manualConsumedCents: remaining,
  };
}

export function buildGoalSpendMeta(input: BuildGoalSpendMetaInput): BuildGoalSpendMetaResult {
  const pool = analyzeGoalFundingPool(
    input.goal,
    input.transactions,
    input.accounts,
    input.excludeTxId,
  );
  const safeExpenseCents = Math.max(0, Math.round(input.expenseAmountCents));
  const fundedCents = Math.min(safeExpenseCents, pool.availableInGoalCents);
  const excessCents = Math.max(0, safeExpenseCents - fundedCents);
  const allocation = allocateAccountReleases(pool, fundedCents, input.payingAccountId);

  const firstLinkedPayId = input.linkedCardPaymentTxIds?.[0] ?? input.linkedCardPaymentTxId;
  const goalMeta: GoalSpendMeta = {
    goalId: input.goal.id,
    fundedCents,
    accountReleases: allocation.accountReleases,
    ...(input.countInBudget === true ? { countInBudget: true } : {}),
    ...(firstLinkedPayId ? { linkedCardPaymentTxId: firstLinkedPayId } : {}),
    ...(input.linkedCardPaymentTxIds?.length
      ? { linkedCardPaymentTxIds: input.linkedCardPaymentTxIds }
      : {}),
  };

  return {
    goalMeta,
    fundedCents,
    excessCents,
    remainingAfterCents: Math.max(0, pool.availableInGoalCents - fundedCents),
    deductedReleasedCents: allocation.deductedReleasedCents,
    manualConsumedCents: allocation.manualConsumedCents,
  };
}

export function getGoalLifecycleState(goal: Goal, pool?: GoalFundingPool): GoalLifecycleState {
  if (goal.finalizedAt) return "finalized";
  const savedCents = pool ? pool.historicalSavedCents : toCents(goal.saved || 0);
  if (savedCents >= toCents(goal.target) || Boolean(goal.achievedAt)) return "ready";
  return "active";
}

export function computeTotalAvailableInGoals(
  goals: Goal[],
  transactions: Transaction[],
  accounts: Account[],
): number {
  let totalCents = 0;
  for (const goal of goals) {
    totalCents += analyzeGoalFundingPool(goal, transactions, accounts).availableInGoalCents;
  }
  return fromCents(totalCents);
}

function isInYearMonth(dateStr: string, year: number, month: number): boolean {
  const d = parseDateLocal(dateStr);
  return d.getFullYear() === year && d.getMonth() === month;
}

function sumReleaseCents(releases: GoalAccountRelease[] | undefined): number {
  if (!releases?.length) return 0;
  let total = 0;
  for (const rel of releases) {
    total += Math.max(0, Math.round(rel.cents));
  }
  return total;
}

export function getGoalReleasedCentsForMonth(
  transactions: Transaction[],
  goals: Goal[],
  year: number,
  month: number,
): number {
  let releasedCents = 0;
  for (const tx of transactions) {
    if (tx.type !== "expense" || !isInYearMonth(tx.date, year, month)) continue;
    releasedCents += sumReleaseCents(tx.goalMeta?.accountReleases);
  }
  for (const goal of goals) {
    for (const disp of goal.surplusDispositions ?? []) {
      if (disp.kind !== "return_to_account" || !isInYearMonth(disp.date, year, month)) continue;
      releasedCents += sumReleaseCents(disp.accountReleases);
    }
  }
  return releasedCents;
}

export function getBudgetCountableExpenseCentsForMonth(
  tx: Transaction,
  year: number,
  month: number,
): number {
  const effectiveCents = getEffectiveExpenseCentsForMonth(tx, year, month);
  if (effectiveCents <= 0) return 0;
  const meta = tx.goalMeta;
  if (!meta || meta.countInBudget === true) return effectiveCents;

  const fundedCents = Math.max(0, Math.round(meta.fundedCents));
  if (fundedCents <= 0) return effectiveCents;

  const inst = tx.installments;
  if (!inst || Math.floor(inst.months) <= 1) {
    return Math.max(0, effectiveCents - fundedCents);
  }

  const months = Math.floor(inst.months);
  const totalCents = toCents(inst.totalAmount || tx.amount);
  const excessCents = Math.max(0, totalCents - fundedCents);
  if (excessCents <= 0) return 0;

  const excessSchedule = splitInstallmentCents(excessCents, months);
  const paidBefore = Math.min(Math.max(0, Math.floor(inst.alreadyPaidCount ?? 0)), months - 1);
  const offset = diffMonthsBetweenYearMonths(inst.firstBillingMonth, formatYearMonth(year, month));
  const idx = paidBefore + offset;
  if (offset < 0 || idx >= months) return 0;
  return Math.min(effectiveCents, excessSchedule[idx] ?? 0);
}
