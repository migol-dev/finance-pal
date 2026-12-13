import { memo } from "react";
import { PieChart, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Budget, BudgetProgress } from "@/lib/budgets";
import type { AppIconId } from "@/lib/icon-ids";
import { BudgetRow } from "./BudgetRow";
import type { BudgetFilterMode } from "./BudgetSummaryRail";

interface BudgetListProps {
  items: BudgetProgress[];
  totalBudgetCount: number;
  filter: BudgetFilterMode;
  categoryIcons: Record<string, AppIconId>;
  onCreateNew: () => void;
  onEdit: (budget: Budget) => void;
  onToggleArchive: (budget: Budget) => void;
  onDelete: (budget: Budget) => void;
}

export const BudgetList = memo(function BudgetList({
  items,
  totalBudgetCount,
  filter,
  categoryIcons,
  onCreateNew,
  onEdit,
  onToggleArchive,
  onDelete,
}: BudgetListProps) {
  if (totalBudgetCount === 0) {
    return (
      <section className="lg:col-span-8 py-12 text-center space-y-4">
        <div className="size-12 rounded-2xl border border-[#E4E0D8] dark:border-white/10 bg-[#FAF8F5] dark:bg-white/[0.04] mx-auto flex items-center justify-center">
          <PieChart className="size-5 text-muted-foreground" strokeWidth={1.5} />
        </div>
        <div className="space-y-1 max-w-sm mx-auto">
          <h2 className="font-display-v2 text-lg text-foreground">
            Sin presupuestos mensuales aún
          </h2>
          <p className="text-xs text-muted-foreground">
            Define topes por categoría para seguir tu ritmo de gasto y recibir alertas privadas al alcanzar 80% o 100%.
          </p>
        </div>
        <Button type="button" onClick={onCreateNew} className="rounded-xl gap-2">
          <Plus className="size-4" strokeWidth={1.75} />
          Crear mi primer presupuesto
        </Button>
      </section>
    );
  }

  if (items.length === 0) {
    const emptyMsg =
      filter === "archived"
        ? "No tienes presupuestos archivados."
        : "Ningún presupuesto coincide con el filtro actual.";
    return (
      <section className="lg:col-span-8 py-12 text-center">
        <p className="text-sm text-muted-foreground">{emptyMsg}</p>
      </section>
    );
  }

  return (
    <section
      aria-label="Lista de presupuestos por categoría"
      className="lg:col-span-8 divide-y divide-[#E4E0D8] dark:divide-white/10"
    >
      {items.map((progress) => (
        <BudgetRow
          key={progress.budget.id}
          progress={progress}
          categoryIcon={categoryIcons[progress.budget.category]}
          onEdit={onEdit}
          onToggleArchive={onToggleArchive}
          onDelete={onDelete}
        />
      ))}
    </section>
  );
});
