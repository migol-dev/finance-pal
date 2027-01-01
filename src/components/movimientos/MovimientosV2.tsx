import { useState } from "react";
import { MONTHS, Transaction, fmt } from "@/lib/finance";
import { ExportDialog } from "@/components/export/ExportDialog";
import { PageHeader } from "@/components/app/PageHeader";
import { ElegantConfirm } from "@/components/app/ElegantConfirm";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { Download, Pencil, Plus, SlidersHorizontal, X } from "lucide-react";
import { useMovimientosState } from "./hooks/useMovimientosState";
import { MovimientosToolbar } from "./MovimientosToolbar";
import { MovimientosList } from "./MovimientosList";
import { TransactionDetailView } from "./TransactionDetailView";
import { TransactionEditForm } from "./TransactionEditForm";
import { TransactionCreateForm } from "./TransactionCreateForm";

export type { TxType, MovimientoRow } from "./types";

function MovimientosActions({
  onExport,
  onNew,
}: {
  onExport: () => void;
  onNew: () => void;
}) {
  return (
    <div className="flex items-center gap-1.5 sm:gap-2 flex-nowrap shrink-0">
      <Button
        type="button"
        variant="outline"
        onClick={onExport}
        aria-label="Exportar vista"
        title="Exportar vista"
        className="min-h-[44px] min-w-[44px] sm:min-h-[40px] sm:min-w-0 px-2.5 sm:px-3 rounded-lg border-border-subtle text-xs font-medium gap-1.5 shrink-0"
      >
        <Download className="size-4 sm:size-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
        <span className="hidden md:inline">Exportar</span>
      </Button>
      <Button
        onClick={onNew}
        aria-label="Nuevo movimiento"
        title="Nuevo movimiento"
        className="min-h-[44px] min-w-[44px] sm:min-h-[40px] sm:min-w-0 px-2.5 sm:px-3.5 rounded-lg text-xs font-medium gap-1.5 shrink-0"
      >
        <Plus className="size-4 sm:size-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
        <span className="hidden md:inline">Nuevo movimiento</span>
      </Button>
    </div>
  );
}

function amountTone(type: Transaction["type"]): string {
  if (type === "income") return "text-success";
  if (type === "transfer") return "text-primary";
  if (type === "saving") return "text-primary";
  return "text-destructive";
}

function amountPrefix(type: Transaction["type"]): string {
  if (type === "income") return "+";
  if (type === "transfer") return "⇄";
  return "-";
}

function typeLabel(type: Transaction["type"]): string {
  if (type === "income") return "Ingreso";
  if (type === "transfer") return "Traspaso";
  if (type === "saving") return "Ahorro";
  return "Gasto";
}

function MovimientosInspector({
  state,
}: {
  state: ReturnType<typeof useMovimientosState>;
}) {
  const {
    accounts,
    selectedRow,
    setSelectedId,
    isEditingSelected,
    setIsEditingSelected,
    updateTx,
    syncInlineReceipt,
    setDeleteConfirm,
    handleOpenNew,
  } = state;

  return (
    <aside
      className="hidden lg:block lg:col-span-5 sticky top-20"
      aria-label="Inspector de detalle"
    >
      {selectedRow ? (
        <div className="rounded-xl border border-border-subtle bg-card p-5 shadow-xs space-y-5">
          <div className="flex items-start justify-between pb-3 border-b border-border-subtle">
            <div className="min-w-0 pr-3">
              <span className="text-[10px] uppercase tracking-wider text-muted-foreground font-semibold">
                Inspector de Movimiento
              </span>
              <h3 className="text-xl font-semibold tracking-tight text-foreground truncate mt-0.5">
                {selectedRow.concept}
              </h3>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {!selectedRow._virtual && (
                <Button
                  size="sm"
                  variant={isEditingSelected ? "default" : "outline"}
                  onClick={() => setIsEditingSelected(!isEditingSelected)}
                  className="h-9 text-xs rounded-lg gap-1"
                >
                  <Pencil className="size-3" strokeWidth={1.5} aria-hidden="true" />
                  {isEditingSelected ? "Ver" : "Editar"}
                </Button>
              )}
              <button
                type="button"
                onClick={() => setSelectedId(null)}
                aria-label="Cerrar panel"
                className="size-9 rounded-lg flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted transition-colors duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between p-3.5 rounded-xl bg-surface-subtle border border-border-subtle">
            <div className="space-y-0.5">
              <span className="text-[11px] text-muted-foreground">Monto registrado</span>
              <p className={`font-mono-tabular text-2xl font-bold ${amountTone(selectedRow.type)}`}>
                {`${amountPrefix(selectedRow.type)}${fmt(selectedRow.amount)}`}
              </p>
            </div>
            <span className="text-xs uppercase font-bold tracking-wider px-2 py-0.5 rounded bg-foreground/10 text-foreground">
              {typeLabel(selectedRow.type)}
            </span>
          </div>

          {isEditingSelected && !selectedRow._virtual ? (
            <TransactionEditForm
              transaction={selectedRow as Transaction}
              accounts={accounts}
              onSave={async (updated) => {
                try {
                  await updateTx(selectedRow.id, updated);
                  void syncInlineReceipt(selectedRow.id, updated.receipt);
                  setIsEditingSelected(false);
                  toast.success("Movimiento actualizado");
                } catch (err) {
                  toast.error(err instanceof Error ? err.message : "No se pudo actualizar el movimiento");
                }
              }}
              onCancel={() => setIsEditingSelected(false)}
              onDelete={() => setDeleteConfirm(selectedRow)}
            />
          ) : (
            <TransactionDetailView
              row={selectedRow}
              accounts={accounts}
              onDelete={() => setDeleteConfirm(selectedRow)}
            />
          )}
        </div>
      ) : (
        <div className="rounded-xl border border-dashed border-border-subtle p-8 text-center flex flex-col items-center justify-center space-y-3">
          <div className="size-12 rounded-lg bg-muted/50 flex items-center justify-center text-muted-foreground">
            <SlidersHorizontal className="size-5" strokeWidth={1.5} aria-hidden="true" />
          </div>
          <h4 className="text-base font-semibold text-foreground">Detalle de Movimiento</h4>
          <p className="text-xs text-muted-foreground max-w-xs leading-relaxed">
            Haz clic en cualquier transacción de la lista para inspeccionar sus datos,
            comprobantes o editar sus valores en tiempo real.
          </p>
          <Button
            size="sm"
            onClick={() => handleOpenNew("expense")}
            className="text-xs rounded-lg font-medium mt-1"
          >
            <Plus className="size-3.5 mr-1" strokeWidth={1.75} aria-hidden="true" />
            Nuevo movimiento
          </Button>
        </div>
      )}
    </aside>
  );
}

function MovimientosMobileDrawer({
  state,
}: {
  state: ReturnType<typeof useMovimientosState>;
}) {
  const {
    accounts,
    isMobileDrawerOpen,
    setIsMobileDrawerOpen,
    selectedRow,
    isEditingSelected,
    setIsEditingSelected,
    updateTx,
    syncInlineReceipt,
    setDeleteConfirm,
  } = state;

  return (
    <Drawer open={isMobileDrawerOpen} onOpenChange={setIsMobileDrawerOpen}>
      <DrawerContent className="lg:hidden max-h-[90dvh] px-4 pb-10">
        <DrawerHeader className="text-left px-0 pb-2">
          <DrawerTitle className="text-lg font-semibold line-clamp-2 break-words leading-snug">
            {selectedRow?.concept ?? "Detalle"}
          </DrawerTitle>
          <DrawerDescription className="text-xs text-muted-foreground">
            Inspecciona o edita los detalles de la transacción.
          </DrawerDescription>
        </DrawerHeader>

        {selectedRow && (
          <div className="space-y-4 pt-2">
            <div className="flex items-center justify-between p-3 rounded-xl bg-surface-subtle border border-border-subtle">
              <span className="text-xs text-muted-foreground font-medium">Monto</span>
              <span
                className={`font-mono-tabular text-xl font-bold ${amountTone(selectedRow.type)}`}
              >
                {`${amountPrefix(selectedRow.type)}${fmt(selectedRow.amount)}`}
              </span>
            </div>

            {isEditingSelected && !selectedRow._virtual ? (
              <TransactionEditForm
                transaction={selectedRow as Transaction}
                accounts={accounts}
                onSave={async (updated) => {
                  try {
                    await updateTx(selectedRow.id, updated);
                    void syncInlineReceipt(selectedRow.id, updated.receipt);
                    setIsEditingSelected(false);
                    setIsMobileDrawerOpen(false);
                    toast.success("Movimiento actualizado");
                  } catch (err) {
                    toast.error(err instanceof Error ? err.message : "No se pudo actualizar el movimiento");
                  }
                }}
                onCancel={() => setIsEditingSelected(false)}
                onDelete={() => {
                  setIsMobileDrawerOpen(false);
                  setDeleteConfirm(selectedRow);
                }}
              />
            ) : (
              <div className="space-y-3">
                <TransactionDetailView
                  row={selectedRow}
                  accounts={accounts}
                  onDelete={() => {
                    setIsMobileDrawerOpen(false);
                    setDeleteConfirm(selectedRow);
                  }}
                  onCloseDrawer={() => setIsMobileDrawerOpen(false)}
                />
                {!selectedRow._virtual && (
                  <Button
                    onClick={() => setIsEditingSelected(true)}
                    className="w-full text-xs rounded-lg"
                    variant="outline"
                  >
                    <Pencil className="size-3.5 mr-1.5" aria-hidden="true" />
                    Editar transacción
                  </Button>
                )}
              </div>
            )}
          </div>
        )}

        <DrawerFooter className="px-0 pt-3">
          <DrawerClose asChild>
            <Button variant="ghost" className="w-full min-h-[48px] text-xs">
              Cerrar
            </Button>
          </DrawerClose>
        </DrawerFooter>
      </DrawerContent>
    </Drawer>
  );
}

function MovimientosCreateDialog({
  state,
}: {
  state: ReturnType<typeof useMovimientosState>;
}) {
  const {
    accounts,
    activeYear,
    activeMonth,
    isNewModalOpen,
    setIsNewModalOpen,
    newDefaultType,
    addTx,
    syncInlineReceipt,
  } = state;

  return (
    <Dialog open={isNewModalOpen} onOpenChange={setIsNewModalOpen}>
      <DialogContent className="rounded-xl max-h-[90vh] overflow-y-auto p-5 sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-lg font-semibold">Nuevo Movimiento</DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            Registra un gasto, ingreso, ahorro o traspaso en tu cuenta.
          </DialogDescription>
        </DialogHeader>

        <TransactionCreateForm
          defaultType={newDefaultType}
          accounts={accounts}
          activeYear={activeYear}
          activeMonth={activeMonth}
          onSave={async (newTx) => {
            try {
              const createdId = await addTx(newTx);
              if (newTx.receipt?.startsWith("data:image/")) {
                void syncInlineReceipt(createdId, newTx.receipt);
              }
              setIsNewModalOpen(false);
              toast.success("Movimiento registrado");
            } catch (err) {
              toast.error(err instanceof Error ? err.message : "No se pudo registrar el movimiento");
            }
          }}
          onCancel={() => setIsNewModalOpen(false)}
        />
      </DialogContent>
    </Dialog>
  );
}

export function MovimientosV2() {
  const state = useMovimientosState();
  const [exportOpen, setExportOpen] = useState(false);
  const {
    accounts,
    activeMonth,
    activeYear,
    customCategories,
    categoriesMap,
    removeTx,
    removeDebt,
    removeDebtPayment,
    query,
    filtered,
    setQuery,
    filter,
    setFilter,
    accountFilter,
    setAccountFilter,
    categoryFilter,
    setCategoryFilter,
    datePreset,
    setDatePreset,
    dateFrom,
    setDateFrom,
    dateTo,
    setDateTo,
    isMoreFiltersOpen,
    setIsMoreFiltersOpen,
    secondaryActiveCount,
    hasActiveFilters,
    resetFilters,
    groupedDays,
    selectedId,
    setSelectedId,
    deleteConfirm,
    setDeleteConfirm,
    handleSelectRow,
    handleOpenNew,
  } = state;

  const handleConfirmDelete = () => {
    if (!deleteConfirm) return;
    if (deleteConfirm._virtual) {
      const debtId = deleteConfirm._debtId;
      if (deleteConfirm.id.startsWith("pay-")) {
        const paymentId = deleteConfirm.id.replace(`pay-${debtId}-`, "");
        removeDebtPayment(debtId, paymentId);
      } else if (deleteConfirm.id.startsWith("debt-")) {
        removeDebt(debtId);
      }
    } else {
      removeTx(deleteConfirm.id);
    }
    if (selectedId === deleteConfirm.id) setSelectedId(null);
    setDeleteConfirm(null);
    toast.success("Movimiento eliminado");
  };

  return (
    <div className="min-h-screen pb-24 lg:pb-12 text-foreground font-sans">
      <PageHeader
        title="Movimientos"
        subtitle={`${MONTHS[activeMonth]} ${activeYear}`}
        showMonthSwitcher
        actions={
          <MovimientosActions
            onExport={() => setExportOpen(true)}
            onNew={() => handleOpenNew("expense")}
          />
        }
      />

      <div className="pt-4">
        <MovimientosToolbar
          query={query}
          onQueryChange={setQuery}
          filter={filter}
          onFilterChange={setFilter}
          accountFilter={accountFilter}
          onAccountFilterChange={setAccountFilter}
          categoryFilter={categoryFilter}
          onCategoryFilterChange={setCategoryFilter}
          datePreset={datePreset}
          onDatePresetChange={setDatePreset}
          dateFrom={dateFrom}
          onDateFromChange={setDateFrom}
          dateTo={dateTo}
          onDateToChange={setDateTo}
          isMoreFiltersOpen={isMoreFiltersOpen}
          onToggleMoreFilters={() => setIsMoreFiltersOpen((prev) => !prev)}
          onOpenMoreFilters={() => setIsMoreFiltersOpen(true)}
          secondaryActiveCount={secondaryActiveCount}
          hasActiveFilters={hasActiveFilters}
          onResetFilters={resetFilters}
          accounts={accounts}
          categoriesMap={categoriesMap}
          customCategories={customCategories}
        />
      </div>

      <section className="px-4 sm:px-6 lg:px-0" aria-label="Listado de movimientos">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <MovimientosList
            groupedDays={groupedDays}
            selectedId={selectedId}
            accounts={accounts}
            activeMonth={activeMonth}
            activeYear={activeYear}
            hasActiveFilters={hasActiveFilters}
            onResetFilters={resetFilters}
            onOpenNew={handleOpenNew}
            onSelectRow={handleSelectRow}
          />
          <MovimientosInspector state={state} />
        </div>
      </section>

      <MovimientosMobileDrawer state={state} />
      <MovimientosCreateDialog state={state} />

      <ElegantConfirm
        open={!!deleteConfirm}
        onOpenChange={(v) => !v && setDeleteConfirm(null)}
        title="¿Eliminar movimiento?"
        description={
          deleteConfirm
            ? `Se eliminará "${deleteConfirm.concept}" (${fmt(deleteConfirm.amount)}). Esta acción no se puede deshacer.`
            : ""
        }
        confirmText="Eliminar"
        destructive
        onConfirm={handleConfirmDelete}
      />
      <ExportDialog
        open={exportOpen}
        onOpenChange={setExportOpen}
        defaultFormat="csv"
        defaultScope="filtered"
        filteredTransactions={filtered as Transaction[]}
      />
    </div>
  );
}
