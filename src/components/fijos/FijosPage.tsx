import { Plus, Search, Trash2 } from "lucide-react";
import { ElegantConfirm } from "@/components/app/ElegantConfirm";
import { PageHeader } from "@/components/app/PageHeader";
import { PillTabs } from "@/components/app/PillTabs";
import { Button } from "@/components/ui/button";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { Input } from "@/components/ui/input";
import { useFinanceData } from "@/hooks/useFinanceData";
import { FREQ_LABEL, type FixedItem } from "@/lib/finance";
import { FijoFormDialog } from "./FijoFormDialog";
import { FijoInspectorPanel } from "./FijoInspectorPanel";
import { FijosListSection } from "./FijosListSection";
import { FijosSummaryStrip } from "./FijosSummaryStrip";
import {
  useFijosState,
  type FixedFrequencyFilter,
  type FixedTypeFilter,
} from "./useFijosState";

type FijosStateValue = ReturnType<typeof useFijosState>;

const TYPE_TABS: FixedTypeFilter[] = [
  "all",
  "income_fixed",
  "expense_fixed",
  "expense_variable",
  "saving_fixed",
];
const TYPE_LABELS: Record<FixedTypeFilter, string> = {
  all: "Todos",
  income_fixed: "Ingresos",
  expense_fixed: "Gastos fijos",
  expense_variable: "Variables",
  saving_fixed: "Ahorros",
};
const FREQ_TABS: FixedFrequencyFilter[] = [
  "all",
  "weekly",
  "biweekly",
  "monthly",
  "quarterly",
  "yearly",
];
const FREQ_TAB_LABELS: Partial<Record<FixedFrequencyFilter, string>> = {
  all: "Todas",
  weekly: FREQ_LABEL.weekly,
  biweekly: FREQ_LABEL.biweekly,
  monthly: FREQ_LABEL.monthly,
  quarterly: FREQ_LABEL.quarterly,
  yearly: FREQ_LABEL.yearly,
};

function FijosHeader({ onNew }: { onNew: () => void }) {
  return (
    <PageHeader
      title="Conceptos Fijos"
      subtitle="Configura ingresos periódicos, suscripciones y gastos recurrentes para proyecciones"
      actions={
        <Button
          type="button"
          onClick={onNew}
          aria-label="Nuevo concepto"
          title="Nuevo concepto"
          className="min-h-[44px] min-w-[44px] sm:min-h-[40px] sm:min-w-0 px-2.5 sm:px-3.5 rounded-lg text-sm font-medium gap-2 shrink-0"
        >
          <Plus className="size-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
          <span className="hidden sm:inline">Nuevo concepto</span>
        </Button>
      }
    />
  );
}

function FijosSearchField({
  query,
  onChange,
}: {
  query: string;
  onChange: (q: string) => void;
}) {
  return (
    <div className="relative">
      <Search
        className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground"
        strokeWidth={1.75}
        aria-hidden="true"
      />
      <Input
        type="search"
        aria-label="Buscar conceptos fijos"
        autoComplete="off"
        value={query}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Buscar por concepto, categoría o nota"
        className="min-h-[48px] sm:min-h-[40px] rounded-lg pl-9 text-sm"
      />
    </div>
  );
}

function FijosFilterBar({ state }: { state: FijosStateValue }) {
  return (
    <div className="pt-4 space-y-3">
      <div className="flex flex-col gap-2.5">
        <PillTabs
          tabs={TYPE_TABS}
          value={state.typeFilter}
          onChange={state.setTypeFilter}
          labels={TYPE_LABELS}
          ariaLabel="Filtrar por tipo de concepto"
          className="w-fit max-w-full"
        />
        <PillTabs
          tabs={FREQ_TABS}
          value={state.frequencyFilter}
          onChange={state.setFrequencyFilter}
          labels={FREQ_TAB_LABELS}
          ariaLabel="Filtrar por frecuencia"
          className="w-full sm:w-fit max-w-full"
        />
      </div>
      <FijosSearchField query={state.query} onChange={state.setQuery} />
    </div>
  );
}

function FijosMobileDrawer({ state }: { state: FijosStateValue }) {
  return (
    <Drawer open={state.isMobileDrawerOpen} onOpenChange={state.setIsMobileDrawerOpen}>
      <DrawerContent className="max-h-[92dvh] px-4 pb-8">
        <DrawerHeader className="sr-only">
          <DrawerTitle>Detalle del concepto fijo</DrawerTitle>
          <DrawerDescription>
            Información de monto, equivalencia mensual, proyección anual y programación.
          </DrawerDescription>
        </DrawerHeader>
        <div className="overflow-y-auto pb-6">
          <FijoInspectorPanel
            item={state.selectedItem}
            accounts={state.accounts}
            onEdit={state.handleOpenEdit}
            onDelete={state.setDeletingItem}
          />
        </div>
      </DrawerContent>
    </Drawer>
  );
}

function FijosMain({ state }: { state: FijosStateValue }) {
  const { toggleFixed } = useFinanceData();
  return (
    <div className="px-4 sm:px-6 lg:px-0 pt-4">
      <FijosSummaryStrip
        monthlyIncome={state.monthlyIncome}
        monthlyExpense={state.monthlyExpense}
        monthlySaving={state.monthlySaving}
        nextUpcoming={state.nextUpcoming}
      />
      <FijosFilterBar state={state} />
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-7">
          <FijosListSection
            items={state.visibleItems}
            totalCount={state.fixedItems.length}
            selectedId={state.selectedId}
            onSelect={state.handleSelectItem}
            onNew={state.handleOpenNew}
            onResetFilters={() => {
              state.setTypeFilter("all");
              state.setFrequencyFilter("all");
              state.setQuery("");
            }}
            onEdit={state.handleOpenEdit}
            onDelete={state.setDeletingItem}
            onToggle={(item: FixedItem) => {
              void toggleFixed(item.id);
            }}
          />
        </div>
        <aside
          className="hidden lg:block lg:col-span-5 sticky top-20"
          aria-label="Inspector de concepto fijo"
        >
          <FijoInspectorPanel
            item={state.selectedItem}
            accounts={state.accounts}
            onEdit={state.handleOpenEdit}
            onDelete={state.setDeletingItem}
          />
        </aside>
      </div>
    </div>
  );
}

function FijosDialogs({ state }: { state: FijosStateValue }) {
  return (
    <>
      <FijoFormDialog
        open={state.isFormOpen}
        onOpenChange={state.setIsFormOpen}
        initial={state.editingItem}
        accounts={state.accounts}
        onSave={state.handleSaveItem}
      />
      <ElegantConfirm
        open={Boolean(state.deletingItem)}
        onOpenChange={(open) => {
          if (!open) state.setDeletingItem(null);
        }}
        title="¿Eliminar concepto recurrente?"
        description={
          <span className="text-sm text-muted-foreground">
            ¿Estás seguro de que deseas eliminar{" "}
            <span className="font-semibold text-foreground">
              &quot;{state.deletingItem?.concept}&quot;
            </span>
            ? Dejará de proyectarse en tu presupuesto.
          </span>
        }
        onConfirm={state.handleConfirmDelete}
        icon={Trash2}
        destructive
        confirmText="Sí, eliminar"
      />
    </>
  );
}

export function FijosPage() {
  const state = useFijosState();
  return (
    <div className="min-h-screen pb-24 lg:pb-12 text-foreground">
      <FijosHeader onNew={state.handleOpenNew} />
      <FijosMain state={state} />
      <FijosMobileDrawer state={state} />
      <FijosDialogs state={state} />
    </div>
  );
}
