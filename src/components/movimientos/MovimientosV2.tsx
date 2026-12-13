import { MONTHS, Transaction, fmt } from "@/lib/finance";
import { Header } from "@/components/app/Header";
import { MonthSwitcher } from "@/components/app/MonthSwitcher";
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
import { buildTransactionsCsv, deliverExportFile } from "@/lib/export";
import { useMovimientosState } from "./hooks/useMovimientosState";
import { MovimientosToolbar } from "./MovimientosToolbar";
import { MovimientosList } from "./MovimientosList";
import { TransactionDetailView } from "./TransactionDetailView";
import { TransactionEditForm } from "./TransactionEditForm";
import { TransactionCreateForm } from "./TransactionCreateForm";

export type { TxType, MovimientoRow } from "./types";

export function MovimientosV2() {
  const {
    accounts,
    activeMonth,
    activeYear,
    customCategories,
    categoriesMap,
    addTx,
    updateTx,
    removeTx,
    removeDebt,
    removeDebtPayment,
    syncInlineReceipt,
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
    selectedRow,
    isEditingSelected,
    setIsEditingSelected,
    isMobileDrawerOpen,
    setIsMobileDrawerOpen,
    isNewModalOpen,
    setIsNewModalOpen,
    newDefaultType,
    deleteConfirm,
    setDeleteConfirm,
    handleSelectRow,
    handleOpenNew,
  } = useMovimientosState();

  const handleExportView = async () => {
    const csv = buildTransactionsCsv(filtered as Transaction[], accounts);
    const filename = `movimientos-${activeYear}-${String(activeMonth + 1).padStart(2, "0")}.csv`;
    await deliverExportFile({
      filename,
      mimeType: "text/csv;charset=utf-8;",
      content: csv,
      title: `Movimientos ${MONTHS[activeMonth]} ${activeYear}`,
    });
    toast.success(`Exportado ${filename}`);
  };

  return (
    <div className="min-h-screen pb-24 lg:pb-12 text-foreground font-sans">
      <Header
        title="Movimientos"
        subtitle={`${MONTHS[activeMonth]} ${activeYear}`}
        action={
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => void handleExportView()}
              aria-label="Exportar vista"
              className="h-9 px-2.5 sm:px-3 rounded-lg border-[#E4E0D8] dark:border-white/10 text-xs font-medium flex items-center gap-1.5 shrink-0"
            >
              <Download className="size-3.5" strokeWidth={1.75} />
              <span className="hidden sm:inline">Exportar</span>
            </Button>
            <Button
              onClick={() => handleOpenNew("expense")}
              className="h-9 px-2.5 sm:px-3.5 rounded-lg bg-primary text-primary-foreground font-medium text-xs shadow-sm hover:opacity-90 active:scale-[0.98] transition-transform duration-100 ease-[cubic-bezier(0.22,1,0.36,1)] flex items-center gap-1.5 shrink-0"
            >
              <Plus className="size-3.5" strokeWidth={1.75} />
              <span className="hidden sm:inline">Nuevo movimiento</span>
              <span className="sm:hidden">Movimiento</span>
            </Button>
          </div>
        }
      />

      <div className="px-4 sm:px-6 mb-4 flex justify-center">
        <MonthSwitcher />
      </div>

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

      <main className="px-4 sm:px-6">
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

          <aside className="hidden lg:block lg:col-span-5 sticky top-20" aria-label="Inspector de detalle">
            {selectedRow ? (
              <div className="rounded-2xl border border-[#E4E0D8] dark:border-white/10 bg-card p-5 shadow-xs space-y-5">
                <div className="flex items-start justify-between pb-3 border-b border-[#E4E0D8] dark:border-white/10">
                  <div className="min-w-0 pr-3">
                    <span className="text-[10px] uppercase tracking-wider text-muted-foreground font-semibold">
                      Inspector de Movimiento
                    </span>
                    <h3 className="font-display-v2 text-xl font-bold tracking-tight text-foreground truncate mt-0.5">
                      {selectedRow.concept}
                    </h3>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {!selectedRow._virtual && (
                      <Button
                        size="sm"
                        variant={isEditingSelected ? "default" : "outline"}
                        onClick={() => setIsEditingSelected(!isEditingSelected)}
                        className="h-8 text-xs rounded-lg gap-1"
                      >
                        <Pencil className="size-3" strokeWidth={1.5} />
                        {isEditingSelected ? "Ver" : "Editar"}
                      </Button>
                    )}
                    <button
                      onClick={() => setSelectedId(null)}
                      className="size-8 rounded-lg flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted transition"
                      title="Cerrar panel"
                    >
                      <X className="size-4" />
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between p-3.5 rounded-xl bg-muted/40 border border-[#E4E0D8]/60 dark:border-white/5">
                  <div className="space-y-0.5">
                    <span className="text-[11px] text-muted-foreground">Monto registrado</span>
                    <p
                      className={`font-mono-tabular text-2xl font-bold tabular-nums ${
                        selectedRow.type === "income"
                          ? "text-emerald-700 dark:text-emerald-400"
                          : selectedRow.type === "transfer"
                          ? "text-sky-700 dark:text-sky-400"
                          : selectedRow.type === "saving"
                          ? "text-blue-700 dark:text-blue-400"
                          : "text-rose-700 dark:text-rose-400"
                      }`}
                    >
                      {`${selectedRow.type === "income" ? "+" : selectedRow.type === "transfer" ? "⇄" : "-"}${fmt(selectedRow.amount)}`}
                    </p>
                  </div>
                  <span className="text-xs uppercase font-bold tracking-wider px-2 py-0.5 rounded bg-foreground/10 text-foreground">
                    {selectedRow.type === "income"
                      ? "Ingreso"
                      : selectedRow.type === "transfer"
                      ? "Traspaso"
                      : selectedRow.type === "saving"
                      ? "Ahorro"
                      : "Gasto"}
                  </span>
                </div>

                {isEditingSelected && !selectedRow._virtual ? (
                  <TransactionEditForm
                    transaction={selectedRow as Transaction}
                    accounts={accounts}
                    onSave={(updated) => {
                      updateTx(selectedRow.id, updated);
                      void syncInlineReceipt(selectedRow.id, updated.receipt);
                      setIsEditingSelected(false);
                      toast.success("Movimiento actualizado");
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
              <div className="rounded-2xl border border-dashed border-[#E4E0D8] dark:border-white/10 p-8 text-center flex flex-col items-center justify-center space-y-3">
                <div className="size-12 rounded-full bg-muted/50 flex items-center justify-center text-muted-foreground">
                  <SlidersHorizontal className="size-5" strokeWidth={1.5} />
                </div>
                <h4 className="font-display-v2 text-base font-semibold text-foreground">
                  Detalle de Movimiento
                </h4>
                <p className="text-xs text-muted-foreground max-w-xs leading-relaxed">
                  Haz clic en cualquier transacción de la lista para inspeccionar sus datos, comprobantes o editar sus valores en tiempo real.
                </p>
                <Button
                  size="sm"
                  onClick={() => handleOpenNew("expense")}
                  className="text-xs rounded-lg bg-primary text-primary-foreground font-medium mt-1"
                >
                  <Plus className="size-3.5 mr-1" strokeWidth={1.75} />
                  Nuevo movimiento
                </Button>
              </div>
            )}
          </aside>
        </div>
      </main>

      <Drawer open={isMobileDrawerOpen} onOpenChange={setIsMobileDrawerOpen}>
        <DrawerContent className="lg:hidden max-h-[90dvh] px-4 pb-10">
          <DrawerHeader className="text-left px-0 pb-2">
            <DrawerTitle className="font-display-v2 text-lg font-bold line-clamp-2 break-words leading-snug">
              {selectedRow?.concept ?? "Detalle"}
            </DrawerTitle>
            <DrawerDescription className="text-xs text-muted-foreground">
              Inspecciona o edita los detalles de la transacción.
            </DrawerDescription>
          </DrawerHeader>

          {selectedRow && (
            <div className="space-y-4 pt-2">
              <div className="flex items-center justify-between p-3 rounded-xl bg-muted/50 border border-[#E4E0D8]/60 dark:border-white/5">
                <span className="text-xs text-muted-foreground font-medium">Monto</span>
                <span
                  className={`font-mono-tabular text-xl font-bold tabular-nums ${
                    selectedRow.type === "income"
                      ? "text-emerald-700 dark:text-emerald-400"
                      : selectedRow.type === "transfer"
                      ? "text-sky-700 dark:text-sky-400"
                      : selectedRow.type === "saving"
                      ? "text-blue-700 dark:text-blue-400"
                      : "text-rose-700 dark:text-rose-400"
                  }`}
                >
                  {`${selectedRow.type === "income" ? "+" : selectedRow.type === "transfer" ? "⇄" : "-"}${fmt(selectedRow.amount)}`}
                </span>
              </div>

              {isEditingSelected && !selectedRow._virtual ? (
                <TransactionEditForm
                  transaction={selectedRow as Transaction}
                  accounts={accounts}
                  onSave={(updated) => {
                    updateTx(selectedRow.id, updated);
                    void syncInlineReceipt(selectedRow.id, updated.receipt);
                    setIsEditingSelected(false);
                    setIsMobileDrawerOpen(false);
                    toast.success("Movimiento actualizado");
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
                      <Pencil className="size-3.5 mr-1.5" />
                      Editar transacción
                    </Button>
                  )}
                </div>
              )}
            </div>
          )}

          <DrawerFooter className="px-0 pt-3">
            <DrawerClose asChild>
              <Button variant="ghost" className="w-full text-xs">
                Cerrar
              </Button>
            </DrawerClose>
          </DrawerFooter>
        </DrawerContent>
      </Drawer>

      <Dialog open={isNewModalOpen} onOpenChange={setIsNewModalOpen}>
        <DialogContent className="rounded-2xl max-h-[90vh] overflow-y-auto p-5 sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="font-display-v2 text-lg font-bold">
              Nuevo Movimiento
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              Registra un gasto, ingreso, ahorro o traspaso en tu cuenta.
            </DialogDescription>
          </DialogHeader>

          <TransactionCreateForm
            defaultType={newDefaultType}
            accounts={accounts}
            activeYear={activeYear}
            activeMonth={activeMonth}
            onSave={(newTx) => {
              const maybeIdPromise = addTx(newTx);
              if (newTx.receipt?.startsWith("data:image/")) {
                void Promise.resolve(maybeIdPromise).then((createdId) =>
                  syncInlineReceipt(createdId, newTx.receipt)
                );
              }
              setIsNewModalOpen(false);
              toast.success("Movimiento registrado");
            }}
            onCancel={() => setIsNewModalOpen(false)}
          />
        </DialogContent>
      </Dialog>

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
        onConfirm={() => {
          if (deleteConfirm) {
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
            if (selectedId === deleteConfirm.id) {
              setSelectedId(null);
            }
            setDeleteConfirm(null);
            toast.success("Movimiento eliminado");
          }
        }}
      />
    </div>
  );
}
