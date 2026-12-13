import { memo, useMemo } from "react";
import { AlertTriangle } from "lucide-react";
import { useFinanceData } from "@/hooks/useFinanceData";
import { computeBudgetProgress, normalizeCategoryKey, type BudgetProgress } from "@/lib/budgets";
import { fmt, type Transaction } from "@/lib/finance";
import { cn } from "@/lib/utils";

interface BudgetImpactBadgeProps {
  type: Transaction["type"];
  category: string;
  amount: number;
  date?: string;
  className?: string;
}

function resolveTargetMonth(dateStr: string | undefined, fallbackYear: number, fallbackMonth: number) {
  if (!dateStr) return { year: fallbackYear, month: fallbackMonth };
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateStr.trim());
  if (!match) return { year: fallbackYear, month: fallbackMonth };
  return { year: Number(match[1]), month: Number(match[2]) - 1 };
}

function buildPreviewTx(category: string, amount: number, year: number, month: number): Transaction {
  const mm = String(month + 1).padStart(2, "0");
  return {
    id: "__budget_preview__",
    type: "expense",
    concept: "preview",
    amount,
    category,
    date: `${year}-${mm}-01`,
  };
}

function formatImpactMessage(progress: BudgetProgress): string {
  const pctText = `${Math.round(progress.pct)}%`;
  if (progress.status === "exceeded") {
    const excess = fmt(Math.max(0, Math.abs(progress.remaining)));
    return `Excederías tu presupuesto de ${progress.budget.category} (${pctText}, +${excess}).`;
  }
  const thresholdText = progress.crossedThreshold ? ` (${progress.crossedThreshold}%)` : "";
  return `Alcanzarías ${pctText} de tu presupuesto de ${progress.budget.category}${thresholdText}.`;
}

export const BudgetImpactBadge = memo(function BudgetImpactBadge({
  type,
  category,
  amount,
  date,
  className,
}: BudgetImpactBadgeProps) {
  const finance = useFinanceData();
  const budgets = finance.budgets;
  const transactions = finance.transactions;
  const accounts = finance.accounts;
  const activeYear = finance.activeYear;
  const activeMonth = finance.activeMonth;

  const projected = useMemo(() => {
    if (type !== "expense" || !Number.isFinite(amount) || amount <= 0) return null;
    const budgetList = budgets ?? [];
    const targetKey = normalizeCategoryKey(category);
    const match = budgetList.find((b) => !b.archived && normalizeCategoryKey(b.category) === targetKey);
    if (!match) return null;

    const { year, month } = resolveTargetMonth(date, activeYear, activeMonth);
    const previewTx = buildPreviewTx(category, amount, year, month);
    const accountIds = (accounts ?? []).map((a) => a.id);
    const next = computeBudgetProgress(match, [...(transactions ?? []), previewTx], {
      year,
      month,
      accountIds,
    });
    return next.status === "ok" ? null : next;
  }, [type, amount, category, date, budgets, transactions, accounts, activeYear, activeMonth]);

  if (!projected) return null;

  const isExceeded = projected.status === "exceeded";
  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="budget-impact-badge"
      className={cn(
        "flex items-center gap-2 rounded-lg border px-2.5 py-2 text-xs font-medium",
        isExceeded
          ? "border-destructive/30 bg-destructive/10 text-destructive"
          : "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300",
        className,
      )}
    >
      <AlertTriangle className="size-3.5 shrink-0" strokeWidth={1.75} />
      <span className="leading-snug">{formatImpactMessage(projected)}</span>
    </div>
  );
});
