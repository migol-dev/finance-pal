import { Plus, Trash2 } from "lucide-react";
import { ElegantConfirm } from "@/components/app/ElegantConfirm";
import { PageHeader } from "@/components/app/PageHeader";
import { Button } from "@/components/ui/button";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import type { Account } from "@/lib/finance";
import { cn } from "@/lib/utils";
import { AccountFormDialog } from "./AccountFormDialog";
import { AccountInspectorPanel } from "./AccountInspectorPanel";
import { AccountsListSection } from "./AccountsListSection";
import { AccountsSummaryStrip } from "./AccountsSummaryStrip";
import { useCuentasState, type AccountGroupFilter } from "./useCuentasState";

type CuentasStateValue = ReturnType<typeof useCuentasState>;

const GROUP_OPTIONS: Array<{ value: AccountGroupFilter; label: string }> = [
  { value: "all", label: "Todas" },
  { value: "liquidity", label: "Liquidez" },
  { value: "credit", label: "Tarjetas" },
  { value: "investment", label: "Inversiones" },
];

function defaultTypeForGroup(group: AccountGroupFilter): Account["type"] {
  if (group === "credit") return "credit_card";
  if (group === "investment") return "investment";
  return "bank";
}

function CuentasHeader({ onNew }: { onNew: () => void }) {
  return (
    <PageHeader
      title="Cuentas"
      subtitle="Tu dinero en un solo lugar: cuentas, tarjetas de crédito e inversiones"
      actions={
        <Button
          type="button"
          onClick={onNew}
          aria-label="Nueva cuenta"
          title="Nueva cuenta"
          className="min-h-[44px] min-w-[44px] sm:min-h-[40px] sm:min-w-0 px-2.5 sm:px-3.5 rounded-lg text-sm font-medium gap-2 shrink-0"
        >
          <Plus className="size-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
          <span className="hidden sm:inline">Nueva cuenta</span>
        </Button>
      }
    />
  );
}

function CuentasGroupFilterBar({
  value,
  onChange,
}: {
  value: AccountGroupFilter;
  onChange: (group: AccountGroupFilter) => void;
}) {
  return (
    <div
      role="group"
      aria-label="Filtrar cuentas por grupo"
      className="flex flex-wrap items-center gap-2 pb-3"
    >
      {GROUP_OPTIONS.map((option) => {
        const active = value === option.value;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(option.value)}
            className={cn(
              "min-h-[48px] sm:min-h-[40px] px-3.5 rounded-lg border text-sm font-medium transition-colors duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
              active
                ? "border-primary bg-primary/10 text-primary"
                : "border-border-subtle bg-transparent text-muted-foreground hover:text-foreground hover:bg-muted/40",
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

function CuentasMobileDrawer({ state }: { state: CuentasStateValue }) {
  return (
    <Drawer open={state.isMobileDrawerOpen} onOpenChange={state.setIsMobileDrawerOpen}>
      <DrawerContent className="max-h-[92dvh] px-4 pb-8">
        <DrawerHeader className="sr-only">
          <DrawerTitle>Detalle de la cuenta</DrawerTitle>
          <DrawerDescription>
            Información de saldo, CLABE, arqueo de efectivo, tarjeta de crédito, inversiones y
            movimientos recientes.
          </DrawerDescription>
        </DrawerHeader>
        <div className="overflow-y-auto pb-6">
          <AccountInspectorPanel
            item={state.selectedItem}
            accounts={state.accounts}
            transactions={state.transactions}
            onEdit={state.handleOpenEdit}
            onDelete={state.setDeletingAccount}
            onPayCreditCard={state.handlePayCreditCard}
            onSettleInstallmentEarly={state.handleSettleInstallmentEarly}
            onCreditYield={state.handleCreditYield}
          />
        </div>
      </DrawerContent>
    </Drawer>
  );
}

function CuentasDeleteDialog({
  account,
  onOpenChange,
  onConfirm,
}: {
  account: Account | null;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => Promise<void> | void;
}) {
  return (
    <ElegantConfirm
      open={Boolean(account)}
      onOpenChange={onOpenChange}
      title="¿Eliminar cuenta?"
      description={
        <span className="text-sm text-muted-foreground">
          ¿Estás seguro de que quieres eliminar{" "}
          <span className="font-semibold text-foreground">
            &quot;{account?.name}&quot;
          </span>
          ? Sus movimientos asociados se desasignarán.
        </span>
      }
      onConfirm={onConfirm}
      icon={Trash2}
      destructive
      confirmText="Sí, eliminar"
    />
  );
}

function CuentasInspector({
  state,
  className,
}: {
  state: CuentasStateValue;
  className?: string;
}) {
  return (
    <AccountInspectorPanel
      item={state.selectedItem}
      accounts={state.accounts}
      transactions={state.transactions}
      onEdit={state.handleOpenEdit}
      onDelete={state.setDeletingAccount}
      onPayCreditCard={state.handlePayCreditCard}
      onSettleInstallmentEarly={state.handleSettleInstallmentEarly}
      onCreditYield={state.handleCreditYield}
      className={className}
    />
  );
}

function CuentasMainContent({
  state,
  onNewType,
}: {
  state: CuentasStateValue;
  onNewType: Account["type"];
}) {
  return (
    <div className="px-4 sm:px-6 lg:px-0 pt-4">
      <CuentasGroupFilterBar value={state.groupFilter} onChange={state.setGroupFilter} />
      <AccountsSummaryStrip
        items={state.items}
        availableLiquidity={state.availableLiquidity}
        totalCash={state.totalCash}
        totalDebit={state.totalBank + state.totalOther}
        totalInvestments={state.totalInvestments}
        estimatedMonthlyYield={state.estimatedMonthlyYield}
        totalCreditDueNow={state.totalCreditDueNow}
        totalCreditUsed={state.totalCreditUsed}
        totalCreditLimit={state.totalCreditLimit}
        creditCardCount={state.creditCardCount}
        investmentCount={state.investmentCount}
      />
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-7">
          <AccountsListSection
            items={state.filteredItems}
            selectedId={state.selectedId}
            groupFilter={state.groupFilter}
            hasAnyAccounts={state.accounts.length > 0}
            hasCashAccount={state.hasCashAccount}
            onSelect={state.handleSelectAccount}
            onClearFilter={() => state.setGroupFilter("all")}
            onNew={() => state.handleOpenNew(onNewType)}
            onNewCash={() => state.handleOpenNew("cash")}
          />
        </div>
        <aside
          className="hidden lg:block lg:col-span-5 sticky top-20"
          aria-label="Inspector de cuenta"
        >
          <CuentasInspector state={state} />
        </aside>
      </div>
    </div>
  );
}

export function CuentasPage() {
  const state = useCuentasState();
  const newType = defaultTypeForGroup(state.groupFilter);

  return (
    <div className="min-h-screen pb-24 lg:pb-12 text-foreground">
      <CuentasHeader onNew={() => state.handleOpenNew(newType)} />
      <CuentasMainContent state={state} onNewType={newType} />
      <CuentasMobileDrawer state={state} />
      <AccountFormDialog
        open={state.isFormOpen}
        onOpenChange={state.setIsFormOpen}
        accounts={state.accounts}
        initial={state.editingAccount}
        defaultType={state.defaultFormType}
        onSave={state.handleSaveAccount}
      />
      <CuentasDeleteDialog
        account={state.deletingAccount}
        onOpenChange={(open) => {
          if (!open) state.setDeletingAccount(null);
        }}
        onConfirm={state.handleConfirmDelete}
      />
    </div>
  );
}
