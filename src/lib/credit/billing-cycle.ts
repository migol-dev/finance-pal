import { parseDateLocal } from "../finance/date";
import type { Account, Debt, Transaction } from "../finance/types";
import {
  addMonthsToYearMonth,
  formatYearMonth,
  fromCents,
  getEffectiveExpenseCentsForMonth,
  getTrackedPrincipalCents,
  listActiveInstallmentPlansForCard,
  parseYearMonth,
  toCents,
} from "./installments";
import type {
  CreditBillingWindow,
  CreditCardStatement,
  CreditUtilizationTone,
} from "./types";

const MS_PER_DAY = 86400000;

function daysInMonth(year: number, month: number): number {
  return new Date(year, month + 1, 0).getDate();
}

function clampedDate(year: number, month: number, day: number): Date {
  const clampedDay = Math.min(Math.max(1, day), daysInMonth(year, month));
  return new Date(year, month, clampedDay, 12, 0, 0);
}

function toCalendarNoon(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate(), 12, 0, 0);
}

function parseCalendarNoon(value: string): Date {
  return toCalendarNoon(parseDateLocal(value));
}

function calendarDayDiff(from: Date, to: Date): number {
  const start = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  const end = new Date(to.getFullYear(), to.getMonth(), to.getDate());
  return Math.round((end.getTime() - start.getTime()) / MS_PER_DAY);
}

export function resolveCreditBillingWindow(
  cutDay: number,
  dueDay: number,
  referenceDate: Date = new Date(),
): CreditBillingWindow {
  const ref = referenceDate ?? new Date();
  const today = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate(), 12, 0, 0);
  const year = today.getFullYear();
  const month = today.getMonth();
  const thisMonthCut = clampedDate(year, month, cutDay);

  let lastCutDate: Date;
  let prevCutDate: Date;
  let nextCutDate: Date;
  if (today.getTime() >= thisMonthCut.getTime()) {
    lastCutDate = thisMonthCut;
    prevCutDate = clampedDate(year, month - 1, cutDay);
    nextCutDate = clampedDate(year, month + 1, cutDay);
  } else {
    lastCutDate = clampedDate(year, month - 1, cutDay);
    prevCutDate = clampedDate(year, month - 2, cutDay);
    nextCutDate = thisMonthCut;
  }

  const lastYear = lastCutDate.getFullYear();
  const lastMonth = lastCutDate.getMonth();
  const paymentDueDate =
    dueDay > cutDay
      ? clampedDate(lastYear, lastMonth, dueDay)
      : clampedDate(lastYear, lastMonth + 1, dueDay);

  return {
    lastCutDate,
    prevCutDate,
    nextCutDate,
    paymentDueDate,
    daysUntilDue: calendarDayDiff(today, paymentDueDate),
    daysUntilNextCut: calendarDayDiff(today, nextCutDate),
    statementYearMonth: formatYearMonth(lastYear, lastMonth),
    nextStatementYearMonth: formatYearMonth(
      nextCutDate.getFullYear(),
      nextCutDate.getMonth(),
    ),
  };
}

function isInternalTransfer(tx: Transaction): boolean {
  return tx.type === "transfer" || Boolean(tx.transferToAccountId);
}

function isDebtIOwe(debt: Debt): boolean {
  return (
    (debt.type ?? "me_deben") === "yo_debo" ||
    (debt.note?.includes("[yo_debo]") ?? false)
  );
}

function expensePrincipalCents(tx: Transaction): number {
  if (
    tx.type === "expense" &&
    tx.installments &&
    (tx.installments.alreadyPaidCount ?? 0) > 0
  ) {
    return getTrackedPrincipalCents(tx);
  }
  return toCents(Math.abs(tx.amount));
}

function applyDebtsToLedgerCents(
  accountId: string,
  debts: Debt[],
  endTs: number,
): number {
  let delta = 0;
  for (const debt of debts) {
    const iOwe = isDebtIOwe(debt);
    const debtDate = parseCalendarNoon(debt.date);
    if (debtDate.getTime() <= endTs && debt.accountId === accountId) {
      const amount = toCents(debt.amount);
      delta += iOwe ? amount : -amount;
    }
    for (const payment of debt.payments ?? []) {
      const payDate = parseCalendarNoon(payment.date);
      if (payDate.getTime() > endTs || payment.accountId !== accountId) continue;
      const amount = toCents(payment.amount);
      delta += iOwe ? -amount : amount;
    }
  }
  return delta;
}

function computeLedgerBalanceCents(
  account: Account,
  transactions: Transaction[],
  debts: Debt[],
  refDate: Date,
): number {
  let cents = toCents(account.initialBalance ?? 0);
  const endTs = refDate.getTime();

  for (const tx of transactions) {
    const date = parseCalendarNoon(tx.date);
    if (date.getTime() > endTs) continue;
    if (isInternalTransfer(tx)) {
      if (tx.accountId === account.id) cents -= toCents(Math.abs(tx.amount));
      if (tx.transferToAccountId === account.id) cents += toCents(Math.abs(tx.amount));
      continue;
    }
    if (tx.accountId !== account.id) continue;
    const amountCents = expensePrincipalCents(tx);
    cents += tx.type === "income" ? amountCents : -amountCents;
  }

  return cents + applyDebtsToLedgerCents(account.id, debts, endTs);
}

function isIncomingTransferTo(tx: Transaction, accountId: string): boolean {
  return (
    (tx.type === "transfer" || Boolean(tx.transferToAccountId)) &&
    tx.transferToAccountId === accountId
  );
}

function paymentsAfterCutCents(
  accountId: string,
  transactions: Transaction[],
  lastCutDate: Date,
  refDate: Date,
): number {
  let total = 0;
  for (const tx of transactions) {
    if (!isIncomingTransferTo(tx, accountId)) continue;
    const date = parseCalendarNoon(tx.date);
    if (date.getTime() > lastCutDate.getTime() && date.getTime() <= refDate.getTime()) {
      total += toCents(Math.abs(tx.amount));
    }
  }
  return total;
}

function paymentsUpToCutCents(
  accountId: string,
  transactions: Transaction[],
  lastCutDate: Date,
): number {
  let total = 0;
  for (const tx of transactions) {
    if (!isIncomingTransferTo(tx, accountId)) continue;
    const date = parseCalendarNoon(tx.date);
    if (date.getTime() <= lastCutDate.getTime()) {
      total += toCents(Math.abs(tx.amount));
    }
  }
  return total;
}

function closedStatementChargesCents(
  accountId: string,
  transactions: Transaction[],
  window: CreditBillingWindow,
): number {
  const lastYear = window.lastCutDate.getFullYear();
  const lastMonth = window.lastCutDate.getMonth();
  let total = 0;
  for (const tx of transactions) {
    if (tx.type !== "expense" || isInternalTransfer(tx) || tx.accountId !== accountId) continue;
    const hasMsi = Boolean(tx.installments && tx.installments.months > 1);
    if (hasMsi) {
      total += getEffectiveExpenseCentsForMonth(tx, lastYear, lastMonth);
      continue;
    }
    const date = parseCalendarNoon(tx.date);
    if (
      date.getTime() > window.prevCutDate.getTime() &&
      date.getTime() <= window.lastCutDate.getTime()
    ) {
      total += toCents(tx.amount);
    }
  }
  return total;
}

function nextStatementAccumulatedCents(
  accountId: string,
  transactions: Transaction[],
  window: CreditBillingWindow,
  refDate: Date,
): number {
  const nextParsed = parseYearMonth(window.nextStatementYearMonth);
  let total = 0;
  for (const tx of transactions) {
    if (tx.type !== "expense" || isInternalTransfer(tx) || tx.accountId !== accountId) continue;
    const hasMsi = Boolean(tx.installments && tx.installments.months > 1);
    if (hasMsi) {
      if (nextParsed) {
        total += getEffectiveExpenseCentsForMonth(
          tx,
          nextParsed.year,
          nextParsed.month,
        );
      }
      continue;
    }
    const date = parseCalendarNoon(tx.date);
    if (
      date.getTime() > window.lastCutDate.getTime() &&
      date.getTime() <= refDate.getTime() &&
      date.getTime() <= window.nextCutDate.getTime()
    ) {
      total += toCents(tx.amount);
    }
  }
  return total;
}

function futureMsiForMonthCents(tx: Transaction, closedYearMonth: string): number {
  const meta = tx.installments;
  if (!meta || meta.months <= 1) return 0;
  const months = Math.floor(meta.months);
  let total = 0;
  for (let k = 0; k < months; k += 1) {
    const ym = addMonthsToYearMonth(meta.firstBillingMonth, k);
    if (ym <= closedYearMonth) continue;
    const parsed = parseYearMonth(ym);
    if (!parsed) continue;
    total += getEffectiveExpenseCentsForMonth(tx, parsed.year, parsed.month);
  }
  return total;
}

function deferredMsiCents(
  accountId: string,
  transactions: Transaction[],
  closedYearMonth: string,
): number {
  let total = 0;
  for (const tx of transactions) {
    if (tx.type !== "expense" || isInternalTransfer(tx) || tx.accountId !== accountId) continue;
    total += futureMsiForMonthCents(tx, closedYearMonth);
  }
  return total;
}

function utilizationTone(pct: number): CreditUtilizationTone {
  if (pct < 30) return "healthy";
  if (pct <= 70) return "moderate";
  return "high";
}

function computeUtilizationPct(usedCents: number, limitCents: number): number {
  if (limitCents <= 0) return 0;
  const raw = Math.round((usedCents / limitCents) * 1000) / 10;
  return Math.min(999, Math.max(0, raw));
}

function statementDueCents(
  account: Account,
  transactions: Transaction[],
  window: CreditBillingWindow,
): number {
  let dueCents = closedStatementChargesCents(account.id, transactions, window);
  const initialCents = toCents(account.initialBalance ?? 0);
  if (initialCents < 0) {
    const paidBefore = paymentsUpToCutCents(
      account.id,
      transactions,
      window.lastCutDate,
    );
    dueCents += Math.max(0, Math.abs(initialCents) - paidBefore);
  }
  return Math.max(0, dueCents);
}

export function computeCreditCardStatement(
  account: Account,
  transactions: Transaction[],
  debts: Debt[] = [],
  referenceDate: Date = new Date(),
): CreditCardStatement {
  const refDate = referenceDate ?? new Date();
  const refNoon = toCalendarNoon(refDate);
  const meta = account.creditCard;
  const creditLimitCents = toCents(meta?.creditLimit ?? 0);
  const cutDay = meta?.cutDay ?? 1;
  const dueDay = meta?.dueDay ?? cutDay;
  const window = resolveCreditBillingWindow(cutDay, dueDay, refNoon);

  const ledgerCents = computeLedgerBalanceCents(account, transactions, debts, refNoon);
  const totalUsedCents = Math.max(0, -ledgerCents);
  const availableCreditCents = Math.max(0, creditLimitCents - totalUsedCents);

  const paymentsAfterLastCutCents = paymentsAfterCutCents(
    account.id,
    transactions,
    window.lastCutDate,
    refNoon,
  );
  const statementTotalDueCents = statementDueCents(
    account,
    transactions,
    window,
  );
  const paymentToAvoidInterestCents = Math.min(
    Math.max(0, statementTotalDueCents - paymentsAfterLastCutCents),
    totalUsedCents,
  );

  const utilizationPct = computeUtilizationPct(totalUsedCents, creditLimitCents);
  return {
    accountId: account.id,
    creditLimit: fromCents(creditLimitCents),
    totalUsed: fromCents(totalUsedCents),
    availableCredit: fromCents(availableCreditCents),
    utilizationPct,
    utilizationTone: utilizationTone(utilizationPct),
    statementTotalDue: fromCents(statementTotalDueCents),
    paymentsAfterLastCut: fromCents(paymentsAfterLastCutCents),
    paymentToAvoidInterest: fromCents(paymentToAvoidInterestCents),
    nextStatementBalance: fromCents(
      nextStatementAccumulatedCents(account.id, transactions, window, refNoon),
    ),
    deferredMsiTotal: fromCents(
      deferredMsiCents(account.id, transactions, window.statementYearMonth),
    ),
    activePlansCount: listActiveInstallmentPlansForCard(account, transactions, refNoon)
      .length,
    window,
  };
}
