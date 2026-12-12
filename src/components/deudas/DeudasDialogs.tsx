import { Account, Debt, fmt } from "@/lib/finance";
import { ElegantConfirm } from "@/components/app/ElegantConfirm";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle } from "@/components/ui/drawer";
import { toast } from "sonner";
import { Trash2 } from "lucide-react";
import { DebtInspectorContent } from "./DebtInspectorContent";
import { DebtEditorForm } from "./DebtEditorForm";

interface DeudasDialogsProps {
  selectedDebt: Debt | null;
  accounts: Account[];
  isMobileDrawerOpen: boolean;
  setIsMobileDrawerOpen: (v: boolean) => void;
  openNewModal: boolean;
  setOpenNewModal: (v: boolean) => void;
  editingDebt: Debt | null;
  setEditingDebt: (d: Debt | null) => void;
  deleteDebt: Debt | null;
  setDeleteDebt: (d: Debt | null) => void;
  deletePayment: { debtId: string; paymentId: string; amount: number } | null;
  setDeletePayment: (p: { debtId: string; paymentId: string; amount: number } | null) => void;
  selectedId: string | null;
  setSelectedId: (id: string | null) => void;
  addDebt: (payload: Omit<Debt, "id" | "payments">) => Promise<unknown>;
  updateDebt: (id: string, payload: Partial<Debt>) => Promise<unknown>;
  removeDebt: (id: string) => Promise<unknown>;
  addDebtPayment: (debtId: string, payment: Omit<Debt["payments"][number], "id">) => Promise<void>;
  removeDebtPayment: (debtId: string, paymentId: string) => Promise<unknown>;
}

export function DeudasDialogs({
  selectedDebt,
  accounts,
  isMobileDrawerOpen,
  setIsMobileDrawerOpen,
  openNewModal,
  setOpenNewModal,
  editingDebt,
  setEditingDebt,
  deleteDebt,
  setDeleteDebt,
  deletePayment,
  setDeletePayment,
  selectedId,
  setSelectedId,
  addDebt,
  updateDebt,
  removeDebt,
  addDebtPayment,
  removeDebtPayment,
}: DeudasDialogsProps) {
  return (
    <>
      <Drawer open={isMobileDrawerOpen} onOpenChange={setIsMobileDrawerOpen}>
        <DrawerContent className="max-h-[90dvh] px-4 pb-10">
          <DrawerHeader className="text-left px-0 pt-4 pb-2">
            <DrawerTitle className="font-display-v2 text-lg">Detalle de Deuda</DrawerTitle>
            <DrawerDescription className="text-xs text-muted-foreground">
              Amortización, abonos e historial
            </DrawerDescription>
          </DrawerHeader>
          {selectedDebt && (
            <DebtInspectorContent
              debt={selectedDebt}
              accounts={accounts}
              onClose={() => setIsMobileDrawerOpen(false)}
              onEdit={() => {
                setIsMobileDrawerOpen(false);
                setEditingDebt(selectedDebt);
              }}
              onDelete={() => {
                setIsMobileDrawerOpen(false);
                setDeleteDebt(selectedDebt);
              }}
              onAddPayment={(payment) => addDebtPayment(selectedDebt.id, payment)}
              onDeletePayment={(paymentId, amount) =>
                setDeletePayment({ debtId: selectedDebt.id, paymentId, amount })
              }
            />
          )}
        </DrawerContent>
      </Drawer>

      <Dialog
        open={openNewModal || !!editingDebt}
        onOpenChange={(v) => {
          if (!v) {
            setOpenNewModal(false);
            setEditingDebt(null);
          }
        }}
      >
        <DialogContent className="rounded-3xl max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="font-display-v2 text-lg">
              {editingDebt ? "Editar deuda" : "Nueva deuda o préstamo"}
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              {editingDebt
                ? "Modifica los datos del registro"
                : "Especifica si prestaste dinero o si contrajiste una deuda"}
            </DialogDescription>
          </DialogHeader>
          <DebtEditorForm
            initial={editingDebt}
            accounts={accounts}
            onSave={async (payload) => {
              try {
                if (editingDebt) {
                  await updateDebt(editingDebt.id, payload);
                  toast.success("Deuda actualizada correctamente");
                } else {
                  await addDebt(payload);
                  toast.success("Deuda registrada exitosamente");
                }
                setOpenNewModal(false);
                setEditingDebt(null);
              } catch (e: unknown) {
                toast.error(e instanceof Error ? e.message : "Error al guardar la deuda");
              }
            }}
          />
        </DialogContent>
      </Dialog>

      <ElegantConfirm
        open={!!deleteDebt}
        onOpenChange={(v) => !v && setDeleteDebt(null)}
        title="¿Eliminar deuda?"
        description={
          <span className="text-sm text-muted-foreground">
            ¿Estás seguro de que deseas eliminar la deuda de{" "}
            <span className="font-bold text-foreground">"{deleteDebt?.person}"</span>? Se eliminarán
            también todos sus abonos registrados.
          </span>
        }
        onConfirm={async () => {
          if (deleteDebt) {
            try {
              await removeDebt(deleteDebt.id);
              toast.success("Deuda eliminada");
              if (selectedId === deleteDebt.id) setSelectedId(null);
            } catch (e: unknown) {
              toast.error(e instanceof Error ? e.message : "Error al eliminar");
            }
            setDeleteDebt(null);
          }
        }}
        icon={Trash2}
        iconColor="bg-destructive"
      />

      <ElegantConfirm
        open={!!deletePayment}
        onOpenChange={(v) => !v && setDeletePayment(null)}
        title="¿Eliminar abono?"
        description={
          <span className="text-sm text-muted-foreground">
            ¿Estás seguro de eliminar el abono de{" "}
            <span className="font-bold font-mono-tabular text-foreground">
              {fmt(deletePayment?.amount ?? 0)}
            </span>
            ? Esto aumentará el saldo pendiente de amortización.
          </span>
        }
        onConfirm={async () => {
          if (deletePayment) {
            try {
              await removeDebtPayment(deletePayment.debtId, deletePayment.paymentId);
              toast.success("Abono eliminado");
            } catch (e: unknown) {
              toast.error(e instanceof Error ? e.message : "Error al eliminar abono");
            }
            setDeletePayment(null);
          }
        }}
        icon={Trash2}
        iconColor="bg-destructive"
      />
    </>
  );
}
