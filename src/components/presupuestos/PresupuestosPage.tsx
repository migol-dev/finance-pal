import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/app/PageHeader";
import { ElegantConfirm } from "@/components/app/ElegantConfirm";
import { MONTHS } from "@/lib/finance";
import { BudgetSummaryRail } from "./BudgetSummaryRail";
import { BudgetList } from "./BudgetList";
import { BudgetFormSheet } from "./BudgetFormSheet";
import { PinToHomeButton } from "@/components/widgets/PinToHomeButton";
import { usePresupuestosState } from "./usePresupuestosState";

type PresupuestosState = ReturnType<typeof usePresupuestosState>;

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
    <PageHeader
      title="Presupuestos"
      subtitle={`Control mensual por categoría · ${MONTHS[activeMonth]} ${activeYear}`}
      showMonthSwitcher
      actions={
        <div className="flex items-center gap-1.5 sm:gap-2 flex-nowrap shrink-0">
          <PinToHomeButton
            family="budgets_radar"
            label="Widget"
            hideWhenUnsupported
          />
          <Button
            type="button"
            onClick={onNewBudget}
            aria-label="Nuevo presupuesto"
            title="Nuevo presupuesto"
            className="min-h-[44px] min-w-[44px] sm:min-h-[40px] sm:min-w-0 px-2.5 sm:px-3.5 rounded-lg gap-1.5 text-xs font-semibold shrink-0"
          >
            <Plus className="size-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span className="hidden md:inline">Nuevo presupuesto</span>
          </Button>
        </div>
      }
    />
  );
}

function PresupuestosContent({ state }: { state: PresupuestosState }) {
  const openCreate = () => {
    state.setEditingBudget(null);
    state.setFormOpen(true);
  };

  return (
    <div className="px-4 sm:px-6 lg:px-0 pt-4 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      <BudgetSummaryRail
        totalBudgeted={state.summary.totalBudgeted}
        totalSpent={state.summary.totalSpent}
        globalPct={state.summary.globalPct}
        globalStatus={state.summary.globalStatus}
        counts={state.summary.counts}
        filter={state.filter}
        onFilterChange={state.setFilter}
        search={state.search}
        onSearchChange={state.setSearch}
      />
      <BudgetList
        items={state.visibleItems}
        totalBudgetCount={state.budgets.length}
        filter={state.filter}
        categoryIcons={state.categoryIcons}
        onCreateNew={openCreate}
        onEdit={(b) => {
          state.setEditingBudget(b);
          state.setFormOpen(true);
        }}
        onToggleArchive={state.handleToggleArchive}
        onDelete={state.setDeletingBudget}
      />
    </div>
  );
}

function PresupuestosModals({ state }: { state: PresupuestosState }) {
  return (
    <>
      <BudgetFormSheet
        open={state.formOpen}
        onOpenChange={state.setFormOpen}
        editingBudget={state.editingBudget}
        existingBudgets={state.budgets}
        onSave={state.handleSave}
      />
      <ElegantConfirm
        open={Boolean(state.deletingBudget)}
        onOpenChange={(open) => !open && state.setDeletingBudget(null)}
        title="¿Eliminar presupuesto?"
        description={`Se eliminará el presupuesto de "${state.deletingBudget?.category ?? ""}". Tus gastos registrados no se modificarán.`}
        onConfirm={state.handleConfirmDelete}
        icon={Trash2}
        destructive
        confirmText="Eliminar"
      />
    </>
  );
}

export function PresupuestosPage() {
  const state = usePresupuestosState();
  const openCreate = () => {
    state.setEditingBudget(null);
    state.setFormOpen(true);
  };

  return (
    <div className="w-full pb-8">
      <PresupuestosHeader
        activeMonth={state.activeMonth}
        activeYear={state.activeYear}
        onNewBudget={openCreate}
      />
      <PresupuestosContent state={state} />
      <PresupuestosModals state={state} />
    </div>
  );
}
