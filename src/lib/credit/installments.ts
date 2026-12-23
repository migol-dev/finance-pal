import { parseDateLocal } from "../finance/date";
import type { InstallmentMeta, Transaction } from "../finance/types";
import type { ActiveInstallmentPlan } from "./types";

export function toCents(amount: number): number {
  return Math.round((Number.isFinite(amount) ? amount : 0) * 100);
}

export function fromCents(cents: number): number {
  return cents / 100;
}

export function formatYearMonth(year: number, monthIndex0: number): string {
  const normalized = new Date(year, monthIndex0, 1);
  const month = String(normalized.getMonth() + 1).padStart(2, "0");
  return `${normalized.getFullYear()}-${month}`;
}

export function parseYearMonth(ym: string): { year: number; month: number } | null {
  const match = /^(\d{4})-(\d{2})$/.exec(ym);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  if (month < 0 || month > 11) return null;
  return { year, month };
}

export function addMonthsToYearMonth(ym: string, delta: number): string {
  const parsed = parseYearMonth(ym);
  if (!parsed) return ym;
  return formatYearMonth(parsed.year, parsed.month + delta);
}

export function diffMonthsBetweenYearMonths(fromYm: string, toYm: string): number {
  const from = parseYearMonth(fromYm);
  const to = parseYearMonth(toYm);
  if (!from || !to) return 0;
  return (to.year - from.year) * 12 + (to.month - from.month);
}

function daysInMonth(year: number, monthIndex0: number): number {
  return new Date(year, monthIndex0 + 1, 0).getDate();
}

function clampInt(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, Math.floor(value)));
}

export function splitInstallmentCents(totalCents: number, months: number): number[] {
  const count = Math.floor(months);
  if (!Number.isFinite(count) || count <= 0) return [];
  const total = Math.round(Number.isFinite(totalCents) ? totalCents : 0);
  const base = Math.floor(total / count);
  const remainder = total - base * count;
  const result: number[] = [];
  for (let i = 0; i < count; i += 1) {
    result.push(base + (i < remainder ? 1 : 0));
  }
  return result;
}

export function resolveFirstBillingMonth(
  purchaseDate: string | Date,
  cutDay?: number,
): string {
  const date = typeof purchaseDate === "string" ? parseDateLocal(purchaseDate) : purchaseDate;
  if (Number.isNaN(date.getTime())) {
    const now = new Date();
    return formatYearMonth(now.getFullYear(), now.getMonth());
  }
  const year = date.getFullYear();
  const month = date.getMonth();
  if (cutDay === undefined || cutDay === null || !Number.isFinite(cutDay)) {
    return formatYearMonth(year, month);
  }
  const clampedCut = Math.min(Math.max(1, Math.floor(cutDay)), daysInMonth(year, month));
  return date.getDate() <= clampedCut
    ? formatYearMonth(year, month)
    : formatYearMonth(year, month + 1);
}

function isInstallmentPlan(meta?: InstallmentMeta): meta is InstallmentMeta {
  return Boolean(meta && Number.isFinite(meta.months) && Math.floor(meta.months) > 1);
}

function dateFallsInMonth(dateValue: string, year: number, month: number): boolean {
  const date = parseDateLocal(dateValue);
  if (Number.isNaN(date.getTime())) return false;
  return date.getFullYear() === year && date.getMonth() === month;
}

function settledYearMonth(settledEarlyAt: string): string | null {
  const prefix = /^(\d{4})-(\d{2})/.exec(settledEarlyAt);
  if (prefix) {
    const month = Number(prefix[2]);
    if (month >= 1 && month <= 12) return `${prefix[1]}-${prefix[2]}`;
  }
  const date = parseDateLocal(settledEarlyAt);
  if (Number.isNaN(date.getTime())) return null;
  return formatYearMonth(date.getFullYear(), date.getMonth());
}

function settledMonthCents(
  schedule: number[],
  paidBefore: number,
  months: number,
  meta: InstallmentMeta,
  offset: number,
): number {
  const settleYm = settledYearMonth(meta.settledEarlyAt ?? "");
  if (!settleYm) return 0;
  const settleOffset = diffMonthsBetweenYearMonths(meta.firstBillingMonth, settleYm);
  if (offset < settleOffset) {
    const index = paidBefore + offset;
    if (offset < 0 || index >= months) return 0;
    return schedule[index] ?? 0;
  }
  if (settleOffset < 0) {
    return offset === settleOffset
      ? schedule.slice(paidBefore).reduce((sum, cents) => sum + cents, 0)
      : 0;
  }
  if (
    offset === settleOffset &&
    paidBefore + settleOffset < months
  ) {
    return schedule
      .slice(paidBefore + settleOffset)
      .reduce((sum, cents) => sum + cents, 0);
  }
  return 0;
}

export function getEffectiveExpenseCentsForMonth(
  tx: Transaction,
  year: number,
  month: number,
): number {
  if (tx.type !== "expense") return 0;
  const meta = tx.installments;
  if (!isInstallmentPlan(meta)) {
    return dateFallsInMonth(tx.date, year, month) ? toCents(tx.amount) : 0;
  }
  const months = Math.floor(meta.months);
  const paidBefore = clampInt(meta.alreadyPaidCount ?? 0, 0, months - 1);
  const totalCents = toCents(meta.totalAmount || tx.amount);
  const schedule = splitInstallmentCents(totalCents, months);
  const monthKey = formatYearMonth(year, month);
  const offset = diffMonthsBetweenYearMonths(meta.firstBillingMonth, monthKey);
  if (meta.settledEarlyAt) {
    return settledMonthCents(schedule, paidBefore, months, meta, offset);
  }
  const index = paidBefore + offset;
  if (offset < 0 || index >= months) return 0;
  return schedule[index] ?? 0;
}

export function getTrackedPrincipalCents(tx: Transaction): number {
  const meta = tx.installments;
  if (!isInstallmentPlan(meta)) {
    return toCents(Math.abs(tx.amount));
  }
  const months = Math.floor(meta.months);
  const totalCents = toCents(meta.totalAmount || tx.amount);
  const schedule = splitInstallmentCents(totalCents, months);
  const paidBefore = clampInt(meta.alreadyPaidCount ?? 0, 0, months - 1);
  return schedule
    .slice(paidBefore)
    .reduce((sum, cents) => sum + cents, 0);
}

function buildInstallmentPlan(
  account: { creditCard?: { cutDay: number } },
  tx: Transaction,
  meta: InstallmentMeta,
  asOfDate: Date,
): ActiveInstallmentPlan | null {
  const months = Math.floor(meta.months);
  if (months <= 1) return null;
  const totalCents = toCents(meta.totalAmount || tx.amount);
  const schedule = splitInstallmentCents(totalCents, months);
  const paidBefore = clampInt(meta.alreadyPaidCount ?? 0, 0, months - 1);

  if (meta.settledEarlyAt) {
    return {
      transaction: tx,
      months,
      paidCount: months,
      remainingCount: 0,
      monthlyCents: 0,
      remainingCents: 0,
      totalCents,
      nextBillingMonth: null,
      isSettled: true,
    };
  }

  const billingYm = resolveFirstBillingMonth(asOfDate, account.creditCard?.cutDay);
  const elapsed = diffMonthsBetweenYearMonths(meta.firstBillingMonth, billingYm);
  const covered = Math.min(Math.max(elapsed, 0), months - paidBefore);
  const paidCount = paidBefore + covered;
  const remainingCount = Math.max(0, months - paidCount);
  if (remainingCount === 0) {
    return {
      transaction: tx,
      months,
      paidCount: months,
      remainingCount: 0,
      monthlyCents: 0,
      remainingCents: 0,
      totalCents,
      nextBillingMonth: null,
      isSettled: true,
    };
  }
  const nextIndex = paidBefore + covered;
  const remainingCents = schedule
    .slice(nextIndex)
    .reduce((sum, cents) => sum + cents, 0);
  return {
    transaction: tx,
    months,
    paidCount,
    remainingCount,
    monthlyCents: schedule[nextIndex] ?? 0,
    remainingCents,
    totalCents,
    nextBillingMonth: addMonthsToYearMonth(meta.firstBillingMonth, covered),
    isSettled: false,
  };
}

export function listActiveInstallmentPlansForCard(
  account: { id: string; creditCard?: { cutDay: number } },
  transactions: Transaction[],
  asOfDate: Date = new Date(),
): ActiveInstallmentPlan[] {
  const refNoon = new Date(
    asOfDate.getFullYear(),
    asOfDate.getMonth(),
    asOfDate.getDate(),
    12,
    0,
    0,
  ).getTime();
  const plans: ActiveInstallmentPlan[] = [];
  for (const tx of transactions) {
    if (tx.accountId !== account.id || tx.type !== "expense") continue;
    const meta = tx.installments;
    if (!isInstallmentPlan(meta)) continue;
    const txDate = parseDateLocal(tx.date);
    const txNoon = new Date(
      txDate.getFullYear(),
      txDate.getMonth(),
      txDate.getDate(),
      12,
      0,
      0,
    ).getTime();
    if (txNoon > refNoon) continue;
    const plan = buildInstallmentPlan(account, tx, meta, asOfDate);
    if (plan && !plan.isSettled) plans.push(plan);
  }
  return plans;
}
