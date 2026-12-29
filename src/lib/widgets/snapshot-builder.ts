import {
  DEFAULT_CATEGORY_EMOJI,
  DEFAULT_CATEGORY_ICON,
} from "../../../shared/catalogs";
import { computeAllBudgetProgress } from "@/lib/budgets";
import {
  cashTotalFromDenominations,
  computeBalances,
  computeCreditCardStatement,
  computeInvestmentProjection,
  fromCents,
  getEffectiveExpenseCentsForMonth,
  getUpcomingOccurrencesForFixedItem,
  iconFor,
  iconIdFor,
  isInternalTransferTx,
  paceForGoal,
  parseDateLocal,
  splitInstallmentCents,
  statusForGoal,
  toCents,
  type AccentColor,
  type Account,
  type Budget,
  type CustomCategory,
  type Debt,
  type FixedItem,
  type Goal,
  type Transaction,
} from "@/lib/finance";
import type {
  WidgetDomainSnapshot,
  WidgetSnapshotAccount,
  WidgetSnapshotBudget,
  WidgetSnapshotCreditCard,
  WidgetSnapshotGoal,
  WidgetSnapshotInvestment,
  WidgetSnapshotRecentTx,
  WidgetSnapshotUpcomingBill,
} from "./types";

export interface BuildWidgetSnapshotInput {
  accounts: Account[];
  transactions: Transaction[];
  fixedItems: FixedItem[];
  goals: Goal[];
  debts: Debt[];
  budgets: Budget[];
  currency: string;
  appTheme: "light" | "dark";
  appAccent: AccentColor;
  customCategories?: CustomCategory[];
  now?: Date;
}

const MAX_RECENT_TXS = 10;
const UPCOMING_WINDOW_DAYS = 14;
const LAST4_RE = /^\d{4}$/;
const MAX_SNAPSHOT_CATEGORIES = 24;

const CANONICAL_DEFAULT_CATEGORIES = new Set([
  ...Object.keys(DEFAULT_CATEGORY_ICON),
  ...Object.keys(DEFAULT_CATEGORY_EMOJI),
]);

const INCOME_CATEGORY_ORDER = [
  "Trabajo / Sueldo",
  "Negocio / Ventas",
  "Rendimientos",
  "Regalos",
  "Otros",
] as const;

const EXPENSE_CATEGORY_ORDER = [
  "Alimentación",
  "Transporte",
  "Vivienda",
  "Servicios",
  "Salud",
  "Educación",
  "Entretenimiento",
  "Compras",
  "Familia y Mascotas",
  "Deudas",
  "Otros",
] as const;

function buildSnapshotCategories(
  preferredOrder: readonly string[],
  customCategories: CustomCategory[] | undefined,
): string[] {
  const result: string[] = [];
  const seen = new Set<string>();

  const push = (raw: string | undefined) => {
    if (result.length >= MAX_SNAPSHOT_CATEGORIES) return;
    const name = raw?.trim();
    if (!name) return;
    const key = name.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    result.push(name);
  };

  for (const name of preferredOrder) {
    if (CANONICAL_DEFAULT_CATEGORIES.has(name)) push(name);
  }
  for (const custom of customCategories ?? []) {
    push(custom?.name);
  }

  return result;
}

function toYMD(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function resolveAccountBalanceCents(account: Account, balances: Record<string, number>): number {
  if (account.type === "cash" && account.denominations && account.denominations.length > 0) {
    return toCents(cashTotalFromDenominations(account.denominations));
  }
  return toCents(balances[account.id] ?? account.initialBalance ?? 0);
}

function sanitizeLast4(account: Account): string | undefined {
  const raw = account.creditCard?.last4;
  return raw && LAST4_RE.test(raw) ? raw : undefined;
}

function buildSnapshotAccounts(
  accounts: Account[],
  balances: Record<string, number>,
): WidgetSnapshotAccount[] {
  return accounts.map((acc) => {
    const last4 = sanitizeLast4(acc);
    return {
      id: acc.id,
      name: acc.name.slice(0, 48),
      type: acc.type,
      balanceCents: resolveAccountBalanceCents(acc, balances),
      ...(last4 ? { last4 } : {}),
    };
  });
}

function computeHeroMonthlyFlow(
  transactions: Transaction[],
  year: number,
  month: number,
): { incomeCents: number; expenseCents: number; netCents: number; trendPct: string; direction: "up" | "down" | "flat" } {
  let incomeCents = 0;
  let expenseCents = 0;

  for (const tx of transactions) {
    if (isInternalTransferTx(tx)) continue;
    const d = parseDateLocal(tx.date);
    if (tx.type === "income" && d.getFullYear() === year && d.getMonth() === month) {
      incomeCents += toCents(Math.abs(tx.amount));
    } else if (tx.type === "expense") {
      expenseCents += Math.max(0, getEffectiveExpenseCentsForMonth(tx, year, month));
    }
  }

  const netCents = incomeCents - expenseCents;
  const pctNum = incomeCents > 0 ? Math.round((netCents / incomeCents) * 100) : 0;
  const direction: "up" | "down" | "flat" =
    netCents > 0 ? "up" : netCents < 0 ? "down" : "flat";
  const sign = pctNum > 0 ? "+" : "";
  return { incomeCents, expenseCents, netCents, trendPct: `${sign}${pctNum}`, direction };
}

function buildSnapshotGoals(
  goals: Goal[],
  customCategories: CustomCategory[] | undefined,
  now: Date,
): WidgetSnapshotGoal[] {
  return goals
    .filter((g) => !g.finalizedAt)
    .map((g) => {
      const savedCents = Math.max(0, toCents(g.saved));
      const targetCents = Math.max(0, toCents(g.target));
      const pct = targetCents > 0 ? Math.min(100, Math.round((savedCents / targetCents) * 1000) / 10) : 0;
      const statusInfo = statusForGoal(g, 2, now);
      const pace = paceForGoal(g, now);
      const iconRef = iconFor({ icon: g.icon, emoji: g.emoji }, customCategories);
      return {
        id: g.id,
        ...(g.folderId ? { folderId: g.folderId } : {}),
        name: g.name.slice(0, 48),
        iconId: iconRef.kind === "icon" ? iconRef.value : "target",
        color: g.color || "#1F7A5B",
        savedCents,
        targetCents,
        pct,
        paceStatus: statusInfo?.kind ?? (savedCents >= targetCents && targetCents > 0 ? "done" : "ontrack"),
        suggestedMonthlyCents: pace ? Math.max(0, toCents(pace.perMonth)) : 0,
        ...(g.deadline ? { deadline: g.deadline } : {}),
      };
    });
}

function buildSnapshotBudgets(
  budgets: Budget[],
  transactions: Transaction[],
  accounts: Account[],
  year: number,
  month: number,
  customCategories: CustomCategory[] | undefined,
  now: Date,
): WidgetSnapshotBudget[] {
  const accountIds = accounts.map((a) => a.id);
  const progressList = computeAllBudgetProgress(
    budgets,
    transactions,
    { year, month, now, accountIds },
    false,
  );
  return progressList.map((p) => ({
    id: p.budget.id,
    category: p.budget.category.slice(0, 40),
    iconId: iconIdFor(p.budget.category, customCategories),
    spentCents: toCents(p.spent),
    limitCents: toCents(p.budget.amount),
    remainingCents: toCents(p.remaining),
    pct: p.pct,
    status: p.status,
    ...(p.projectedEom !== undefined ? { projectedEomCents: toCents(p.projectedEom) } : {}),
  }));
}

function buildSnapshotCreditCards(
  accounts: Account[],
  transactions: Transaction[],
  debts: Debt[],
  now: Date,
): WidgetSnapshotCreditCard[] {
  const cards: WidgetSnapshotCreditCard[] = [];
  for (const acc of accounts) {
    if (acc.type !== "credit_card" || !acc.creditCard) continue;
    const st = computeCreditCardStatement(acc, transactions, debts, now);
    const last4 = sanitizeLast4(acc);
    cards.push({
      accountId: acc.id,
      name: acc.name.slice(0, 48),
      ...(last4 ? { last4 } : {}),
      paymentToAvoidInterestCents: toCents(st.paymentToAvoidInterest),
      nextStatementCents: toCents(st.nextStatementBalance),
      deferredMsiCents: toCents(st.deferredMsiTotal),
      availableCreditCents: toCents(st.availableCredit),
      creditLimitCents: toCents(st.creditLimit),
      utilizationPct: st.utilizationPct,
      utilizationTone: st.utilizationTone,
      dueDateISO: toYMD(st.window.paymentDueDate),
      daysUntilDue: st.window.daysUntilDue,
      activePlansCount: st.activePlansCount,
    });
  }
  return cards.sort((a, b) => a.daysUntilDue - b.daysUntilDue);
}

function buildSnapshotInvestments(
  accounts: Account[],
  balances: Record<string, number>,
  now: Date,
): WidgetSnapshotInvestment[] {
  const items: WidgetSnapshotInvestment[] = [];
  for (const acc of accounts) {
    if (acc.type !== "investment" || !acc.investment) continue;
    const balanceCents = Math.max(0, resolveAccountBalanceCents(acc, balances));
    const proj = computeInvestmentProjection(fromCents(balanceCents), acc.investment, now);
    items.push({
      accountId: acc.id,
      name: acc.name.slice(0, 48),
      balanceCents,
      annualRatePct: proj.annualRatePct,
      liquidity: acc.investment.liquidity,
      dailyYieldCents: toCents(proj.dailyYield),
      monthlyYieldCents: toCents(proj.monthlyYield),
      suggestedYieldCents: toCents(proj.suggestedYieldToCredit),
      daysUntilMaturity: proj.daysUntilMaturity,
    });
  }
  return items;
}

function buildSnapshotUpcomingBills(
  fixedItems: FixedItem[],
  creditCards: WidgetSnapshotCreditCard[],
  accountsById: Map<string, Account>,
  transactions: Transaction[],
  now: Date,
): WidgetSnapshotUpcomingBill[] {
  const bills: WidgetSnapshotUpcomingBill[] = [];

  for (const item of fixedItems) {
    if (!item.active || item.type === "income_fixed") continue;
    const occs = getUpcomingOccurrencesForFixedItem(item, transactions, now, 1);
    const next = occs[0];
    if (!next || next.alreadyRecorded || next.daysUntil > UPCOMING_WINDOW_DAYS) continue;
    const accName = item.accountId ? accountsById.get(item.accountId)?.name : undefined;
    bills.push({
      id: `fixed:${item.id}:${next.dueISO}`,
      kind: "fixed_item",
      title: item.concept.slice(0, 48),
      subtitle: accName ? `${item.category} · ${accName}` : item.category,
      amountCents: Math.max(0, toCents(item.amount)),
      dueISO: next.dueISO,
      daysUntil: next.daysUntil,
      ...(item.accountId ? { accountId: item.accountId } : {}),
    });
  }

  for (const card of creditCards) {
    if (card.paymentToAvoidInterestCents <= 0 || card.daysUntilDue > UPCOMING_WINDOW_DAYS) continue;
    const label = card.last4 ? `${card.name} ••${card.last4}` : card.name;
    bills.push({
      id: `card:${card.accountId}:${card.dueDateISO}`,
      kind: "credit_card_due",
      title: `Corte ${label}`,
      subtitle: "Pago para no generar intereses",
      amountCents: card.paymentToAvoidInterestCents,
      dueISO: card.dueDateISO,
      daysUntil: card.daysUntilDue,
      accountId: card.accountId,
    });
  }

  return bills.sort((a, b) => a.daysUntil - b.daysUntil).slice(0, 12);
}

function buildMsiLabel(tx: Transaction, currency: string): string | undefined {
  if (!tx.installments || tx.installments.months <= 1) return undefined;
  const totalCents = toCents(tx.installments.totalAmount || tx.amount);
  const schedule = splitInstallmentCents(totalCents, tx.installments.months);
  const monthlyCents = schedule[tx.installments.alreadyPaidCount ?? 0] ?? schedule[0] ?? 0;
  const monthlyFmt = (monthlyCents / 100).toFixed(0);
  return `${tx.installments.months} MSI · ${currency === "MXN" ? "$" : ""}${monthlyFmt}/mes`;
}

function buildDailyPulse(
  transactions: Transaction[],
  accountsById: Map<string, Account>,
  budgets: WidgetSnapshotBudget[],
  currency: string,
  customCategories: CustomCategory[] | undefined,
  now: Date,
): WidgetDomainSnapshot["dailyPulse"] {
  const todayISO = toYMD(now);
  let spentTodayCents = 0;

  for (const tx of transactions) {
    if (tx.type !== "expense" || isInternalTransferTx(tx)) continue;
    const d = parseDateLocal(tx.date);
    if (toYMD(d) === todayISO) {
      spentTodayCents += Math.max(0, toCents(tx.amount));
    }
  }

  const totalRemainingCents = budgets.reduce((sum, b) => sum + Math.max(0, b.remainingCents), 0);
  const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const remainingDays = Math.max(1, daysInMonth - now.getDate() + 1);
  const safeDailyAllowanceCents =
    totalRemainingCents > 0 ? Math.round(totalRemainingCents / remainingDays) : 0;

  const recentTransactions: WidgetSnapshotRecentTx[] = [...transactions]
    .sort((a, b) => parseDateLocal(b.date).getTime() - parseDateLocal(a.date).getTime())
    .slice(0, MAX_RECENT_TXS)
    .map((tx) => {
      const msiLabel = buildMsiLabel(tx, currency);
      const accountName = tx.accountId ? accountsById.get(tx.accountId)?.name ?? "Cuenta" : "General";
      const iconRef = iconFor({ icon: tx.icon, category: tx.category }, customCategories);
      return {
        id: tx.id,
        concept: tx.concept.slice(0, 48),
        category: tx.category.slice(0, 32),
        iconId: iconRef.kind === "icon" ? iconRef.value : "tag",
        type: tx.type,
        amountCents: Math.abs(toCents(tx.amount)),
        dateISO: toYMD(parseDateLocal(tx.date)),
        accountName: accountName.slice(0, 32),
        ...(msiLabel ? { msiLabel } : {}),
      };
    });

  return { spentTodayCents, safeDailyAllowanceCents, recentTransactions };
}

function sumHeroPillars(
  accounts: Account[],
  balances: Record<string, number>,
  goals: Goal[],
  creditCards: WidgetSnapshotCreditCard[],
) {
  let cashCents = 0;
  let debitBankCents = 0;
  let investmentsTotalCents = 0;

  for (const acc of accounts) {
    const balCents = resolveAccountBalanceCents(acc, balances);
    if (acc.type === "cash") cashCents += Math.max(0, balCents);
    else if (acc.type === "bank" || acc.type === "other") debitBankCents += Math.max(0, balCents);
    else if (acc.type === "investment") investmentsTotalCents += Math.max(0, balCents);
  }

  // Zero Double Counting invariant:
  // availableMoneyCents ONLY sums cash + bank + other (never investments, goals, or credit_card).
  const availableMoneyCents = cashCents + debitBankCents;
  const goalsSavedCents = goals
    .filter((g) => !g.finalizedAt)
    .reduce((sum, g) => sum + Math.max(0, toCents(g.saved)), 0);
  const creditDueThisCycleCents = creditCards.reduce(
    (sum, c) => sum + Math.max(0, c.paymentToAvoidInterestCents),
    0,
  );

  return { cashCents, debitBankCents, availableMoneyCents, investmentsTotalCents, goalsSavedCents, creditDueThisCycleCents };
}

/**
 * Builds a privacy-safe, cent-accurate snapshot for Android Glance home screen widgets.
 * Reuses Finance Pal's pure domain engines with zero duplicate math.
 */
export function buildWidgetDomainSnapshot(input: BuildWidgetSnapshotInput): WidgetDomainSnapshot {
  const now = input.now ?? new Date();
  const year = now.getFullYear();
  const month = now.getMonth();
  const balances = computeBalances(input.accounts, input.transactions, input.debts, undefined, input.goals);
  const accountsById = new Map(input.accounts.map((a) => [a.id, a]));

  const creditCards = buildSnapshotCreditCards(input.accounts, input.transactions, input.debts, now);
  const pillars = sumHeroPillars(input.accounts, balances, input.goals, creditCards);
  const flow = computeHeroMonthlyFlow(input.transactions, year, month);
  const budgets = buildSnapshotBudgets(
    input.budgets,
    input.transactions,
    input.accounts,
    year,
    month,
    input.customCategories,
    now,
  );

  return {
    schemaVersion: 1,
    generatedAt: now.toISOString(),
    currency: input.currency || "MXN",
    appTheme: input.appTheme,
    appAccent: input.appAccent,
    hero: {
      ...pillars,
      monthlyNetFlowCents: flow.netCents,
      trendPct: flow.trendPct,
      trendDirection: flow.direction,
    },
    accounts: buildSnapshotAccounts(input.accounts, balances),
    goals: buildSnapshotGoals(input.goals, input.customCategories, now),
    budgets,
    creditCards,
    upcomingBills: buildSnapshotUpcomingBills(input.fixedItems, creditCards, accountsById, input.transactions, now),
    investments: buildSnapshotInvestments(input.accounts, balances, now),
    dailyPulse: buildDailyPulse(
      input.transactions,
      accountsById,
      budgets,
      input.currency || "MXN",
      input.customCategories,
      now,
    ),
    expenseCategories: buildSnapshotCategories(EXPENSE_CATEGORY_ORDER, input.customCategories),
    incomeCategories: buildSnapshotCategories(INCOME_CATEGORY_ORDER, input.customCategories),
  };
}
