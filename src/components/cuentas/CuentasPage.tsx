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
import { AccountFormDialog } from "./AccountFormDialog";
import { AccountInspectorPanel } from "./AccountInspectorPanel";
import { AccountsListSection } from "./AccountsListSection";
import { AccountsSummaryStrip } from "./AccountsSummaryStrip";
import { useCuentasState } from "./useCuentasState";

type CuentasStateValue = ReturnType<typeof useCuentasState>;

function CuentasHeader({
  onNew,
}: {
  onNew: () => void;
}) {
  return (
    <PageHeader
      title="Cuentas"
      subtitle="Administra tus saldos, cuentas bancarias y efectivo físico"
      actions={
        <Button
          type="button"
          onClick={onNew}
          className="min-h-[48px] sm:min-h-[40px] rounded-lg text-sm font-medium gap-2"
        >
          <Plus className="size-4" strokeWidth={1.75} aria-hidden="true" />
          Nueva cuenta
        </Button>
      }
    />
  );
}

function CuentasMobileDrawer({
  state,
}: {
  state: CuentasStateValue;
}) {
  return (
    <Drawer open={state.isMobileDrawerOpen} onOpenChange={state.setIsMobileDrawerOpen}>
      <DrawerContent className="max-h-[92dvh] px-4 pb-8">
        <DrawerHeader className="sr-only">
          <DrawerTitle>Detalle de la cuenta</DrawerTitle>
          <DrawerDescription>
            Información de saldo, CLABE, arqueo de efectivo y movimientos recientes.
          </DrawerDescription>
        </DrawerHeader>
        <div className="overflow-y-auto pb-6">
          <AccountInspectorPanel
            item={state.selectedItem}
            onEdit={state.handleOpenEdit}
            onDelete={state.setDeletingAccount}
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

function CuentasMainContent({ state }: { state: CuentasStateValue }) {
  return (
    <div className="px-4 sm:px-6 lg:px-0 pt-4">
      <AccountsSummaryStrip
        items={state.items}
        totalLiquidity={state.totalLiquidity}
        totalCash={state.totalCash}
        totalBank={state.totalBank}
        cashPct={state.cashPct}
        bankPct={state.bankPct}
      />
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-7">
          <AccountsListSection
            items={state.items}
            selectedId={state.selectedId}
            hasCashAccount={state.hasCashAccount}
            onSelect={state.handleSelectAccount}
            onNew={() => state.handleOpenNew("bank")}
            onNewCash={() => state.handleOpenNew("cash")}
          />
        </div>
        <aside
          className="hidden lg:block lg:col-span-5 sticky top-20"
          aria-label="Inspector de cuenta"
        >
          <AccountInspectorPanel
            item={state.selectedItem}
            onEdit={state.handleOpenEdit}
            onDelete={state.setDeletingAccount}
          />
        </aside>
      </div>
    </div>
  );
}

export function CuentasPage() {
  const state = useCuentasState();

  return (
    <div className="min-h-screen pb-24 lg:pb-12 text-foreground">
      <CuentasHeader onNew={() => state.handleOpenNew("bank")} />
      <CuentasMainContent state={state} />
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
