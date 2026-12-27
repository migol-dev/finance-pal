import { computeAllBudgetProgress, type Budget, type BudgetStatus } from "@/lib/budgets";
import {
  MONTHS,
  fmt,
  fromCents,
  getEffectiveExpenseCentsForMonth,
  getGoalReleasedCentsForMonth,
  parseDateLocal,
  type Account,
  type Goal,
  type Transaction,
} from "@/lib/finance";
import { formatIsoDate } from "../csv";
import type { ReportExportPrivacyOptions } from "../transformers";

export interface MonthlyReportOptions {
  year: number;
  month: number;
  transactions: Transaction[];
  accounts: Account[];
  budgets: Budget[];
  goals?: Goal[];
  profileName?: string;
  includeCategories?: boolean;
  includeBudgets?: boolean;
  includeTopMovements?: boolean;
  privacy?: ReportExportPrivacyOptions;
}

export interface MonthlyCategoryRow {
  category: string;
  amountText: string;
  sharePctText: string;
}

export interface MonthlyBudgetRow {
  category: string;
  spentText: string;
  limitText: string;
  pctText: string;
  statusLabel: string;
  status: BudgetStatus;
}

export interface MonthlyMovementRow {
  date: string;
  concept: string;
  category: string;
  accountLabel: string;
  typeLabel: string;
  amountText: string;
}

export interface MonthlyReportModel {
  periodLabel: string;
  ownerLabel?: string;
  hideAmounts: boolean;
  kpis: { label: string; value: string }[];
  categories: MonthlyCategoryRow[];
  budgets: MonthlyBudgetRow[];
  topMovements: MonthlyMovementRow[];
  includeCategories: boolean;
  includeBudgets: boolean;
  includeTopMovements: boolean;
}

const STATUS_LABELS: Record<BudgetStatus, string> = {
  ok: "OK",
  warning: "Alerta",
  exceeded: "Excedido",
};

const TYPE_LABELS: Record<Transaction["type"], string> = {
  income: "Ingreso",
  expense: "Gasto",
  saving: "Ahorro",
  transfer: "Traspaso",
};

function isInternalTransfer(tx: Transaction, accountIds: Set<string>): boolean {
  return tx.type === "transfer" || Boolean(tx.transferToAccountId && accountIds.has(tx.transferToAccountId));
}

function buildAccountMap(accounts: Account[], anonymize?: boolean): Map<string, string> {
  const map = new Map<string, string>();
  accounts.forEach((acc, i) => {
    map.set(acc.id, anonymize ? `Cuenta ${i + 1}` : acc.name);
  });
  return map;
}

function formatMoney(amount: number, hideAmounts?: boolean): string {
  return hideAmounts ? "••••" : fmt(amount);
}

function summarizeMonthTransactions(
  transactions: Transaction[],
  year: number,
  month: number,
  accountIds: Set<string>,
  goals: Goal[] = [],
): { income: number; expense: number; saving: number; netSaving: number; byCat: Map<string, number> } {
  let income = 0;
  let expenseCents = 0;
  let saving = 0;
  const byCatCents = new Map<string, number>();

  for (const tx of transactions) {
    if (isInternalTransfer(tx, accountIds)) continue;
    if (tx.type === "expense") {
      const cents = getEffectiveExpenseCentsForMonth(tx, year, month);
      if (cents > 0) {
        expenseCents += cents;
        byCatCents.set(tx.category, (byCatCents.get(tx.category) ?? 0) + cents);
      }
      continue;
    }
    const dt = parseDateLocal(tx.date);
    if (Number.isNaN(dt.getTime()) || dt.getFullYear() !== year || dt.getMonth() !== month) continue;
    if (tx.type === "income") {
      if (tx.category !== "Meta") income += tx.amount;
      else saving -= tx.amount;
    } else if (tx.type === "saving") {
      saving += tx.amount;
    }
  }
  const netSaving = saving - fromCents(getGoalReleasedCentsForMonth(transactions, goals, year, month));
  const byCat = new Map<string, number>();
  byCatCents.forEach((cents, category) => byCat.set(category, fromCents(cents)));
  return { income, expense: fromCents(expenseCents), saving: Math.max(0, netSaving), netSaving, byCat };
}

function buildCategoryRows(
  byCat: Map<string, number>,
  totalExpense: number,
  hideAmounts?: boolean
): MonthlyCategoryRow[] {
  return Array.from(byCat.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([category, amount]) => {
      const share = totalExpense > 0 ? Math.round((amount / totalExpense) * 1000) / 10 : 0;
      return {
        category,
        amountText: formatMoney(amount, hideAmounts),
        sharePctText: `${share.toFixed(1)}%`,
      };
    });
}

function buildBudgetRows(
  budgets: Budget[],
  transactions: Transaction[],
  year: number,
  month: number,
  accountIds: Set<string>,
  hideAmounts?: boolean
): MonthlyBudgetRow[] {
  return computeAllBudgetProgress(
    budgets,
    transactions,
    { year, month, accountIds: Array.from(accountIds) },
    false
  ).map((p) => ({
    category: p.budget.category,
    spentText: formatMoney(p.spent, hideAmounts),
    limitText: formatMoney(p.budget.amount, hideAmounts),
    pctText: `${Math.round(p.pct)}%`,
    statusLabel: STATUS_LABELS[p.status],
    status: p.status,
  }));
}

function buildTopMovementRows(
  monthTxs: Transaction[],
  accountMap: Map<string, string>,
  privacy: ReportExportPrivacyOptions,
  year: number,
  month: number,
): MonthlyMovementRow[] {
  return monthTxs
    .map((tx) => {
      const hasMsi = Boolean(tx.type === "expense" && tx.installments && tx.installments.months > 1);
      const effectiveAmount = hasMsi
        ? fromCents(getEffectiveExpenseCentsForMonth(tx, year, month))
        : tx.amount;
      const baseConcept =
        privacy.anonymizeAccounts && tx.type === "transfer" ? "Traspaso interno" : tx.concept;
      const concept = hasMsi
        ? `${baseConcept} (MSI ${tx.installments!.months}m · total ${formatMoney(tx.installments!.totalAmount || tx.amount, privacy.hideAmounts)})`
        : baseConcept;
      return { tx, effectiveAmount, concept };
    })
    .sort((a, b) => b.effectiveAmount - a.effectiveAmount)
    .slice(0, 10)
    .map(({ tx, effectiveAmount, concept }) => ({
      date: formatIsoDate(tx.date),
      concept,
      category: tx.category,
      accountLabel: tx.accountId ? (accountMap.get(tx.accountId) ?? "Cuenta") : "—",
      typeLabel: TYPE_LABELS[tx.type] ?? tx.type,
      amountText: formatMoney(effectiveAmount, privacy.hideAmounts),
    }));
}

export function buildMonthlyReportModel(options: MonthlyReportOptions): MonthlyReportModel {
  const privacy = options.privacy ?? {};
  const hideAmounts = Boolean(privacy.hideAmounts);
  const accountIds = new Set(options.accounts.map((a) => a.id));
  const accountMap = buildAccountMap(options.accounts, privacy.anonymizeAccounts);

  const monthTxs = options.transactions.filter((t) => {
    const dt = parseDateLocal(t.date);
    return !Number.isNaN(dt.getTime()) && dt.getFullYear() === options.year && dt.getMonth() === options.month;
  });

  const { income, expense, saving, netSaving, byCat } = summarizeMonthTransactions(
    options.transactions,
    options.year,
    options.month,
    accountIds,
    options.goals ?? [],
  );
  const net = income - expense - netSaving;
  const savingsRate = income > 0 ? Math.max(0, (saving / income) * 100) : 0;

  return {
    periodLabel: `${MONTHS[options.month] ?? ""} ${options.year}`.trim(),
    ownerLabel: privacy.excludeProfileName ? undefined : options.profileName?.trim() || undefined,
    hideAmounts,
    kpis: [
      { label: "Ingresos", value: formatMoney(income, hideAmounts) },
      { label: "Gastos", value: formatMoney(expense, hideAmounts) },
      { label: "Ahorros", value: formatMoney(saving, hideAmounts) },
      { label: "Neto", value: formatMoney(net, hideAmounts) },
      { label: "Tasa ahorro", value: `${savingsRate.toFixed(1)}%` },
    ],
    categories: buildCategoryRows(byCat, expense, hideAmounts),
    budgets: buildBudgetRows(options.budgets, options.transactions, options.year, options.month, accountIds, hideAmounts),
    topMovements: buildTopMovementRows(monthTxs, accountMap, privacy, options.year, options.month),
    includeCategories: options.includeCategories !== false,
    includeBudgets: options.includeBudgets !== false,
    includeTopMovements: options.includeTopMovements !== false,
  };
}
