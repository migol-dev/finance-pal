import { useState } from "react";
import { toast } from "sonner";
import { useFinanceData } from "@/hooks/useFinanceData";
import {
  buildAnnualSummaryCsv,
  buildTransactionsCsv,
  deliverExportFile,
  type AnnualCsvMonthRow,
  type AnnualCsvTotals,
  type ReportExportPrivacyOptions,
} from "@/lib/export";
import {
  MONTHS,
  MONTHS_SHORT,
  isFixedActiveInMonth,
  isIOweDebt,
  monthlyAmount,
  parseDateLocal,
  type Account,
  type Budget,
  type Debt,
  type FixedItem,
  type Transaction,
} from "@/lib/finance";

export type ExportFormat = "csv" | "pdf";
export type ExportScope = "filtered" | "month" | "annual";

export interface AnnualSummaryPayload {
  monthly: AnnualCsvMonthRow[];
  totals: AnnualCsvTotals;
  savingsRate: number;
}

export interface PdfSectionsState {
  categories: boolean;
  budgets: boolean;
  movements: boolean;
}

interface UseExportActionParams {
  defaultFormat?: ExportFormat;
  defaultScope?: ExportScope;
  filteredTransactions?: Transaction[];
  annualSummary?: AnnualSummaryPayload;
  onSuccess?: () => void;
}

function accumulateFixedItems(
  idx: number,
  year: number,
  fixedItems: FixedItem[],
  transactions: Transaction[]
) {
  let income = 0;
  let expense = 0;
  let saving = 0;
  for (const item of fixedItems) {
    if (!isFixedActiveInMonth(item, year, idx)) continue;
    const recorded = transactions
      .filter((t) => {
        if (t.fixedId !== item.id) return false;
        const dt = parseDateLocal(t.date);
        return dt.getFullYear() === year && dt.getMonth() === idx;
      })
      .reduce((sum, t) => sum + t.amount, 0);
    const val = Math.max(0, monthlyAmount(item) - recorded);
    if (item.type === "income_fixed") income += val;
    else if (item.type === "saving_fixed") saving += val;
    else expense += val;
  }
  return { income, expense, saving };
}

function accumulateTransactions(
  idx: number,
  year: number,
  transactions: Transaction[],
  accountIds: Set<string>
) {
  let income = 0;
  let expense = 0;
  let saving = 0;
  for (const tx of transactions) {
    const dt = parseDateLocal(tx.date);
    if (dt.getFullYear() !== year || dt.getMonth() !== idx) continue;
    if (tx.type === "transfer" || (tx.transferToAccountId && accountIds.has(tx.transferToAccountId))) {
      continue;
    }
    if (tx.type === "income") income += tx.amount;
    else if (tx.type === "saving") saving += tx.amount;
    else expense += tx.amount;
  }
  return { income, expense, saving };
}

function accumulateDebts(idx: number, year: number, debts: Debt[]) {
  let income = 0;
  let expense = 0;
  for (const debt of debts) {
    const owe = isIOweDebt(debt);
    const dd = parseDateLocal(debt.date);
    if (!owe && dd.getFullYear() === year && dd.getMonth() === idx) expense += debt.amount;
    for (const pay of debt.payments ?? []) {
      const pd = parseDateLocal(pay.date);
      if (pd.getFullYear() !== year || pd.getMonth() !== idx) continue;
      if (owe) expense += pay.amount;
      else income += pay.amount;
    }
  }
  return { income, expense };
}

function computeAnnualSummary(
  transactions: Transaction[],
  fixedItems: FixedItem[],
  debts: Debt[],
  accounts: Account[],
  year: number
): AnnualSummaryPayload {
  const accountIds = new Set(accounts.map((a) => a.id));
  const monthly = MONTHS.map((_, idx) => {
    const f = accumulateFixedItems(idx, year, fixedItems, transactions);
    const t = accumulateTransactions(idx, year, transactions, accountIds);
    const d = accumulateDebts(idx, year, debts);
    const inc = f.income + t.income + d.income;
    const exp = f.expense + t.expense + d.expense;
    const sav = f.saving + t.saving;
    const tasa = inc > 0 ? Math.max(0, (sav / inc) * 100) : 0;
    return {
      mes: MONTHS_SHORT[idx],
      Ingresos: Math.round(Math.max(0, inc)),
      Gastos: Math.round(Math.max(0, exp)),
      Ahorros: Math.round(Math.max(0, sav)),
      Neto: Math.round(inc - exp - sav),
      Tasa: Math.round(tasa * 10) / 10,
    };
  });
  const totals = monthly.reduce(
    (acc, row) => ({
      income: acc.income + row.Ingresos,
      expense: acc.expense + row.Gastos,
      saving: acc.saving + row.Ahorros,
      net: acc.net + row.Neto,
    }),
    { income: 0, expense: 0, saving: 0, net: 0 }
  );
  return { monthly, totals, savingsRate: totals.income > 0 ? (totals.saving / totals.income) * 100 : 0 };
}

interface ExecuteExportInput {
  format: ExportFormat;
  scope: ExportScope;
  year: number;
  month: number;
  accounts: Account[];
  transactions: Transaction[];
  budgets: Budget[];
  fixedItems: FixedItem[];
  debts: Debt[];
  profileName?: string;
  filteredTransactions?: Transaction[];
  annualSummary?: AnnualSummaryPayload;
  pdfSections: PdfSectionsState;
  privacy: ReportExportPrivacyOptions;
}

async function executeExportRequest(input: ExecuteExportInput): Promise<string> {
  if (input.format === "pdf") {
    const { exportMonthlyReportPdf } = await import("@/lib/export/pdf");
    const txs =
      input.scope === "filtered" && input.filteredTransactions
        ? input.filteredTransactions
        : input.transactions;
    const res = await exportMonthlyReportPdf({
      year: input.year,
      month: input.month,
      transactions: txs,
      accounts: input.accounts,
      budgets: input.budgets,
      profileName: input.profileName,
      includeCategories: input.pdfSections.categories,
      includeBudgets: input.pdfSections.budgets,
      includeTopMovements: input.pdfSections.movements,
      privacy: input.privacy,
    });
    return res.filename;
  }

  const mm = String(input.month + 1).padStart(2, "0");
  if (input.scope === "annual") {
    const annual =
      input.annualSummary ??
      computeAnnualSummary(input.transactions, input.fixedItems, input.debts, input.accounts, input.year);
    const csv = buildAnnualSummaryCsv(annual.monthly, annual.totals, annual.savingsRate, input.privacy);
    const filename = `resumen-${input.year}.csv`;
    await deliverExportFile({ filename, mimeType: "text/csv;charset=utf-8;", content: csv });
    return filename;
  }

  const rows =
    input.scope === "filtered" && input.filteredTransactions
      ? input.filteredTransactions
      : input.transactions.filter((t) => {
          const dt = parseDateLocal(t.date);
          return dt.getFullYear() === input.year && dt.getMonth() === input.month;
        });
  const csv = buildTransactionsCsv(rows, input.accounts, input.privacy);
  const filename = `movimientos-${input.year}-${mm}.csv`;
  await deliverExportFile({ filename, mimeType: "text/csv;charset=utf-8;", content: csv });
  return filename;
}

async function runExportFromFinance(params: {
  finance: ReturnType<typeof useFinanceData>;
  format: ExportFormat;
  scope: ExportScope;
  filteredTransactions?: Transaction[];
  annualSummary?: AnnualSummaryPayload;
  pdfSections: PdfSectionsState;
  privacy: ReportExportPrivacyOptions;
}): Promise<string> {
  const { finance } = params;
  return executeExportRequest({
    format: params.format,
    scope: params.scope,
    year: finance.activeYear,
    month: finance.activeMonth,
    accounts: finance.accounts ?? [],
    transactions: finance.transactions ?? [],
    budgets: finance.budgets ?? [],
    fixedItems: finance.fixedItems ?? [],
    debts: finance.debts ?? [],
    profileName: finance.profile?.name,
    filteredTransactions: params.filteredTransactions,
    annualSummary: params.annualSummary,
    pdfSections: params.pdfSections,
    privacy: params.privacy,
  });
}

const DEFAULT_PRIVACY: ReportExportPrivacyOptions = {
  hideAmounts: false,
  excludeNotes: false,
  excludePayee: false,
  anonymizeAccounts: false,
  excludeProfileName: false,
};

export function useExportAction({
  defaultFormat = "csv",
  defaultScope = "month",
  filteredTransactions,
  annualSummary,
  onSuccess,
}: UseExportActionParams) {
  const finance = useFinanceData();
  const [format, setFormat] = useState<ExportFormat>(defaultFormat);
  const [scope, setScope] = useState<ExportScope>(
    defaultScope === "filtered" && !filteredTransactions ? "month" : defaultScope
  );
  const [pdfSections, setPdfSections] = useState<PdfSectionsState>({
    categories: true,
    budgets: true,
    movements: true,
  });
  const [privacy, setPrivacy] = useState<ReportExportPrivacyOptions>(DEFAULT_PRIVACY);
  const [exporting, setExporting] = useState(false);

  const handleExport = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      const filename = await runExportFromFinance({
        finance,
        format,
        scope,
        filteredTransactions,
        annualSummary,
        pdfSections,
        privacy,
      });
      toast.success(`Exportado ${filename}`);
      onSuccess?.();
    } catch {
      toast.error("No se pudo generar el archivo de exportación");
    } finally {
      setExporting(false);
    }
  };

  return {
    activeYear: finance.activeYear,
    activeMonth: finance.activeMonth,
    hasFilteredScope: Boolean(filteredTransactions),
    format,
    setFormat,
    scope,
    setScope,
    pdfSections,
    setPdfSections,
    privacy,
    setPrivacy,
    exporting,
    handleExport,
  };
}
