import { memo, useMemo } from "react";
import { Link } from "react-router-dom";
import { ChevronRight, Plus } from "lucide-react";
import { AppIcon } from "@/components/icons/AppIcon";
import { BudgetProgressBar } from "./BudgetProgressBar";
import { useFinanceData } from "@/hooks/useFinanceData";
import { computeAllBudgetProgress, type BudgetProgress } from "@/lib/budgets";
import { fmt, getCategoriesIconMap } from "@/lib/finance";
import { cn } from "@/lib/utils";

interface BudgetsDashboardWidgetProps {
  mask: (s: string) => string;
}

function EmptyBudgetsWidget() {
  return (
    <div className="space-y-3 pt-2" data-testid="budgets-dashboard-widget">
      <div className="flex items-center justify-between">
        <h2 className="font-display-v2 text-base font-bold text-foreground">Presupuestos del mes</h2>
        <Link
          to="/presupuestos"
          className="text-xs font-semibold text-primary hover:text-primary/80 transition inline-flex items-center gap-1"
        >
          Ver todos
          <ChevronRight className="size-3.5" strokeWidth={1.5} />
        </Link>
      </div>
      <div className="py-6 px-4 text-center border border-dashed border-[#E4E0D8] dark:border-white/10 rounded-xl space-y-2">
        <p className="text-sm font-semibold text-foreground">Sin presupuestos activos</p>
        <p className="text-xs text-muted-foreground max-w-xs mx-auto">
          Define topes mensuales por categoría para vigilar tus gastos en tiempo real.
        </p>
        <Link
          to="/presupuestos"
          className="mt-2 px-3.5 py-1.5 rounded-lg bg-primary text-primary-foreground text-xs font-bold transition hover:opacity-90 active:scale-95 inline-flex items-center gap-1.5"
        >
          <Plus className="size-3.5" strokeWidth={1.75} />
          Configurar presupuesto
        </Link>
      </div>
    </div>
  );
}

function BudgetMiniRow({
  item,
  iconName,
  mask,
}: {
  item: BudgetProgress;
  iconName?: string;
  mask: (s: string) => string;
}) {
  const statusTone =
    item.status === "exceeded"
      ? "text-destructive"
      : item.status === "warning"
        ? "text-amber-600 dark:text-amber-400"
        : "text-foreground";

  return (
    <div className="py-3 first:pt-1 last:pb-1 space-y-1.5" data-testid={`dashboard-budget-${item.budget.id}`}>
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-2 min-w-0">
          <AppIcon name={iconName ?? "tag"} className="size-4 text-muted-foreground shrink-0" />
          <span className="text-sm font-medium text-foreground truncate">{item.budget.category}</span>
        </span>
        <span className={cn("text-xs font-semibold font-mono-tabular shrink-0", statusTone)}>
          {Math.round(item.pct)}%
        </span>
      </div>
      <BudgetProgressBar
        pct={item.pct}
        status={item.status}
        categoryLabel={item.budget.category}
        compact
      />
      <div className="flex items-center justify-between text-[11px] text-muted-foreground font-mono-tabular">
        <span>{mask(fmt(item.spent))}</span>
        <span>de {mask(fmt(item.budget.amount))}</span>
      </div>
    </div>
  );
}

export const BudgetsDashboardWidget = memo(function BudgetsDashboardWidget({
  mask,
}: BudgetsDashboardWidgetProps) {
  const finance = useFinanceData();
  const budgets = useMemo(() => finance.budgets ?? [], [finance.budgets]);
  const transactions = useMemo(() => finance.transactions ?? [], [finance.transactions]);
  const accounts = useMemo(() => finance.accounts ?? [], [finance.accounts]);
  const categoryIcons = useMemo(
    () => getCategoriesIconMap(finance.customCategories),
    [finance.customCategories],
  );

  const topItems = useMemo(() => {
    const accountIds = accounts.map((a) => a.id);
    return computeAllBudgetProgress(
      budgets,
      transactions,
      { year: finance.activeYear, month: finance.activeMonth, accountIds },
      false,
    ).slice(0, 3);
  }, [budgets, transactions, accounts, finance.activeYear, finance.activeMonth]);

  if (topItems.length === 0) return <EmptyBudgetsWidget />;

  return (
    <div className="space-y-2 pt-2" data-testid="budgets-dashboard-widget">
      <div className="flex items-center justify-between">
        <h2 className="font-display-v2 text-base font-bold text-foreground">Presupuestos del mes</h2>
        <Link
          to="/presupuestos"
          className="text-xs font-semibold text-primary hover:text-primary/80 transition inline-flex items-center gap-1"
        >
          Ver todos
          <ChevronRight className="size-3.5" strokeWidth={1.5} />
        </Link>
      </div>
      <div className="divide-y divide-[#E4E0D8] dark:divide-white/10 rounded-xl border border-[#E4E0D8] dark:border-white/10 px-4 py-2 bg-card/40">
        {topItems.map((item) => (
          <BudgetMiniRow
            key={item.budget.id}
            item={item}
            iconName={categoryIcons[item.budget.category]}
            mask={mask}
          />
        ))}
      </div>
    </div>
  );
});
