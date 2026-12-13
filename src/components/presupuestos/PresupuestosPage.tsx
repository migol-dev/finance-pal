import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { MonthSwitcher } from "@/components/app/MonthSwitcher";
import { ElegantConfirm } from "@/components/app/ElegantConfirm";
import { MONTHS } from "@/lib/finance";
import { BudgetSummaryRail } from "./BudgetSummaryRail";
import { BudgetList } from "./BudgetList";
import { BudgetFormSheet } from "./BudgetFormSheet";
import { usePresupuestosState } from "./usePresupuestosState";

function PresupuestosHeader({
  activeMonth,
  activeYear,
  onNewBudget,
}: {
  activeMonth: number;
  activeYear: number;
  onNewBudget: () => void;
}) {
  return (
    <header className="px-5 lg:px-0 pt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#E4E0D8] dark:border-white/10 pb-5">
      <div>
        <h1 className="font-display-v2 text-2xl font-bold tracking-tight text-foreground">
          Presupuestos
        </h1>
        <p className="text-xs text-muted-foreground mt-0.5">
          Control mensual por categoría · {MONTHS[activeMonth]} {activeYear}
        </p>
      </div>
      <div className="flex items-center gap-2.5 flex-wrap">
        <MonthSwitcher />
        <Button type="button" onClick={onNewBudget} className="rounded-xl gap-2 h-10 text-xs font-semibold">
          <Plus className="size-4" strokeWidth={1.75} />
          Nuevo presupuesto
        </Button>
      </div>
    </header>
  );
}

export function PresupuestosPage() {
  const s = usePresupuestosState();
  const [_mounted] = useState(true);
  void _mounted;

  const openCreate = () => {
    s.setEditingBudget(null);
    s.setFormOpen(true);
  };

  return (
    <div className="w-full space-y-6 lg:space-y-8 pb-8 animate-in fade-in duration-300">
      <PresupuestosHeader activeMonth={s.activeMonth} activeYear={s.activeYear} onNewBudget={openCreate} />

      <div className="px-5 lg:px-0 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <BudgetSummaryRail
          totalBudgeted={s.summary.totalBudgeted}
          totalSpent={s.summary.totalSpent}
          globalPct={s.summary.globalPct}
          globalStatus={s.summary.globalStatus}
          counts={s.summary.counts}
          filter={s.filter}
          onFilterChange={s.setFilter}
          search={s.search}
          onSearchChange={s.setSearch}
        />
        <BudgetList
          items={s.visibleItems}
          totalBudgetCount={s.budgets.length}
          filter={s.filter}
          categoryIcons={s.categoryIcons}
          onCreateNew={openCreate}
          onEdit={(b) => {
            s.setEditingBudget(b);
            s.setFormOpen(true);
          }}
          onToggleArchive={s.handleToggleArchive}
          onDelete={s.setDeletingBudget}
        />
      </div>

      <BudgetFormSheet
        open={s.formOpen}
        onOpenChange={s.setFormOpen}
        editingBudget={s.editingBudget}
        existingBudgets={s.budgets}
        onSave={s.handleSave}
      />

      <ElegantConfirm
        open={Boolean(s.deletingBudget)}
        onOpenChange={(open) => !open && s.setDeletingBudget(null)}
        title="¿Eliminar presupuesto?"
        description={`Se eliminará el presupuesto de "${s.deletingBudget?.category ?? ""}". Tus gastos registrados no se modificarán.`}
        onConfirm={s.handleConfirmDelete}
        icon={Trash2}
        destructive
        confirmText="Eliminar"
      />
    </div>
  );
}
