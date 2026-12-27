import {
  PAYMENT_METHOD_LABEL,
  fromCents,
  splitInstallmentCents,
  toCents,
  type Account,
  type Goal,
  type Transaction,
} from "@/lib/finance";
import { buildCsv, formatCsvAmount, formatIsoDate, type CsvCell } from "./csv";

export interface ReportExportPrivacyOptions {
  hideAmounts?: boolean;
  excludeNotes?: boolean;
  excludePayee?: boolean;
  anonymizeAccounts?: boolean;
  excludeProfileName?: boolean;
}

export interface AnnualCsvMonthRow {
  mes: string;
  Ingresos: number;
  Gastos: number;
  Ahorros: number;
  Neto: number;
  Tasa: number;
}

export interface AnnualCsvTotals {
  income: number;
  expense: number;
  saving: number;
  net: number;
}

const TX_TYPE_LABELS: Record<Transaction["type"], string> = {
  income: "Ingreso",
  expense: "Gasto",
  saving: "Ahorro",
  transfer: "Traspaso",
};

function buildAccountLabelMap(
  accounts: Account[],
  anonymize?: boolean
): Map<string, string> {
  const map = new Map<string, string>();
  accounts.forEach((acc, idx) => {
    map.set(acc.id, anonymize ? `Cuenta ${idx + 1}` : acc.name);
  });
  return map;
}

function resolveAccountLabel(
  accountId: string | undefined,
  accountMap: Map<string, string>,
  anonymize?: boolean
): string {
  if (!accountId) return "";
  if (accountId === "__external") return anonymize ? "Cuenta externa" : "Externa";
  return accountMap.get(accountId) ?? (anonymize ? "Cuenta" : accountId);
}

function formatMsiPlan(tx: Transaction, hideAmounts?: boolean): string {
  const meta = tx.installments;
  if (!meta || !Number.isFinite(meta.months)) return "";
  const months = Math.floor(meta.months);
  if (months <= 1) return "";
  if (meta.settledEarlyAt) return `${months} MSI (Liquidado)`;
  if (hideAmounts) return "••••";
  const totalCents = toCents(meta.totalAmount || tx.amount);
  const paid = Math.min(Math.max(0, Math.floor(meta.alreadyPaidCount ?? 0)), months - 1);
  const quota = splitInstallmentCents(totalCents, months)[paid] ?? 0;
  if (paid > 0) {
    return `${months - paid}/${months} MSI (${fromCents(quota).toFixed(2)}/mes)`;
  }
  return `${months} MSI (${fromCents(quota).toFixed(2)}/mes)`;
}

function formatGoalFunding(
  tx: Transaction,
  goalMap: Map<string, string>,
  hideAmounts?: boolean,
): string {
  const meta = tx.goalMeta;
  if (!meta?.goalId) return "";
  const label = goalMap.get(meta.goalId) ?? "Meta";
  if (hideAmounts) return `${label} (••••)`;
  return `${label} (${fromCents(meta.fundedCents).toFixed(2)})`;
}

function formatTransactionCsvRow(
  tx: Transaction,
  accountMap: Map<string, string>,
  goalMap: Map<string, string>,
  privacy: ReportExportPrivacyOptions
): CsvCell[] {
  const amountCell: CsvCell = privacy.hideAmounts ? "••••" : formatCsvAmount(tx.amount);
  const origin = resolveAccountLabel(tx.accountId, accountMap, privacy.anonymizeAccounts);
  const dest = resolveAccountLabel(tx.transferToAccountId, accountMap, privacy.anonymizeAccounts);
  const method = tx.paymentMethod ? PAYMENT_METHOD_LABEL[tx.paymentMethod] : "";
  const payee = privacy.excludePayee || privacy.anonymizeAccounts ? "" : (tx.externalPayee?.name ?? "");
  const note = privacy.excludeNotes ? "" : (tx.note ?? "");

  return [
    formatIsoDate(tx.date),
    TX_TYPE_LABELS[tx.type] ?? tx.type,
    tx.concept ?? "",
    tx.category ?? "",
    amountCell,
    origin,
    dest,
    method,
    payee,
    note,
    formatMsiPlan(tx, privacy.hideAmounts),
    formatGoalFunding(tx, goalMap, privacy.hideAmounts),
  ];
}

export function buildTransactionsCsv(
  rows: Transaction[],
  accounts: Account[],
  privacy: ReportExportPrivacyOptions = {},
  goals: Goal[] = []
): string {
  const headers = [
    "Fecha",
    "Tipo",
    "Concepto",
    "Categoría",
    "Monto",
    "Cuenta origen",
    "Cuenta destino",
    "Método de pago",
    "Beneficiario",
    "Nota",
    "Plan MSI",
    "Meta asociada",
  ];
  const accountMap = buildAccountLabelMap(accounts, privacy.anonymizeAccounts);
  const goalMap = new Map(goals.map((g) => [g.id, g.name]));
  const csvRows = rows.map((tx) => formatTransactionCsvRow(tx, accountMap, goalMap, privacy));
  return buildCsv(headers, csvRows);
}

export function buildAnnualSummaryCsv(
  monthly: AnnualCsvMonthRow[],
  totals: AnnualCsvTotals,
  savingsRate: number,
  privacy: ReportExportPrivacyOptions = {}
): string {
  const headers = ["Mes", "Ingresos", "Gastos", "Ahorros", "Neto", "Tasa de ahorro (%)"];
  const maskOrNum = (n: number): CsvCell => (privacy.hideAmounts ? "••••" : Number(n.toFixed(2)));
  const csvRows: CsvCell[][] = monthly.map((m) => [
    m.mes,
    maskOrNum(m.Ingresos),
    maskOrNum(m.Gastos),
    maskOrNum(m.Ahorros),
    maskOrNum(m.Neto),
    Number(m.Tasa.toFixed(1)),
  ]);
  csvRows.push([
    "TOTAL",
    maskOrNum(totals.income),
    maskOrNum(totals.expense),
    maskOrNum(totals.saving),
    maskOrNum(totals.net),
    Number(savingsRate.toFixed(1)),
  ]);
  return buildCsv(headers, csvRows);
}
