import { Account, Goal, GoalFolder, Transaction } from "@/lib/finance";
import { GoalForm } from "@/pages/metas/GoalForm";
import { FolderForm } from "@/pages/metas/FolderForm";
import { ElegantConfirm } from "@/components/app/ElegantConfirm";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle } from "@/components/ui/drawer";
import { toast } from "sonner";
import { Trash2 } from "lucide-react";
import type { FinalizeGoalInput, SpendFromGoalInput } from "@/store/slices/goal-slice";
import { GoalInspectorContent } from "./GoalInspectorContent";
import { SpendGoalDialog } from "./SpendGoalDialog";
import { FinalizeGoalDialog } from "./FinalizeGoalDialog";

interface MetasDialogsProps {
  selectedGoal: Goal | null;
  goals: Goal[];
  transactions: Transaction[];
  accounts: Account[];
  goalFolders: GoalFolder[];
  selectedFolderId: string | null;
  isMobileDrawerOpen: boolean;
  setIsMobileDrawerOpen: (v: boolean) => void;
  openGoalModal: boolean;
  setOpenGoalModal: (v: boolean) => void;
  editingGoal: Goal | null;
  setEditingGoal: (g: Goal | null) => void;
  deleteGoal: Goal | null;
  setDeleteGoal: (g: Goal | null) => void;
  spendGoal: Goal | null;
  setSpendGoal: (g: Goal | null) => void;
  finalizeGoalTarget: Goal | null;
  setFinalizeGoalTarget: (g: Goal | null) => void;
  openFolderModal: boolean;
  setOpenFolderModal: (v: boolean) => void;
  editingFolder: GoalFolder | null;
  setEditingFolder: (f: GoalFolder | null) => void;
  deleteFolder: GoalFolder | null;
  setDeleteFolder: (f: GoalFolder | null) => void;
  selectedId: string | null;
  setSelectedId: (id: string | null) => void;
  setSelectedFolderId: (id: string | null) => void;
  addGoal: (g: Omit<Goal, "id" | "contributions">) => Promise<unknown>;
  updateGoal: (id: string, patch: Partial<Goal>) => Promise<unknown>;
  removeGoal: (id: string) => Promise<unknown>;
  contributeGoal: (goalId: string, amount: number, date: string, accountId?: string) => Promise<void>;
  spendFromGoal: (input: SpendFromGoalInput) => Promise<string | null>;
  finalizeGoal: (input: FinalizeGoalInput) => Promise<void>;
  reopenGoal: (goalId: string) => Promise<void>;
  uploadReceipt?: (input: { transactionId: string; file: File | Blob | string; mimeType: string }) => Promise<unknown>;
  addGoalFolder: (f: Omit<GoalFolder, "id">) => Promise<unknown>;
  updateGoalFolder: (id: string, patch: Partial<GoalFolder>) => Promise<unknown>;
  removeGoalFolder: (id: string) => Promise<unknown>;
}

export function MetasDialogs({
  selectedGoal,
  goals,
  transactions,
  accounts,
  goalFolders,
  selectedFolderId,
  isMobileDrawerOpen,
  setIsMobileDrawerOpen,
  openGoalModal,
  setOpenGoalModal,
  editingGoal,
  setEditingGoal,
  deleteGoal,
  setDeleteGoal,
  spendGoal,
  setSpendGoal,
  finalizeGoalTarget,
  setFinalizeGoalTarget,
  openFolderModal,
  setOpenFolderModal,
  editingFolder,
  setEditingFolder,
  deleteFolder,
  setDeleteFolder,
  selectedId,
  setSelectedId,
  setSelectedFolderId,
  addGoal,
  updateGoal,
  removeGoal,
  contributeGoal,
  spendFromGoal,
  finalizeGoal,
  reopenGoal,
  uploadReceipt,
  addGoalFolder,
  updateGoalFolder,
  removeGoalFolder,
}: MetasDialogsProps) {
  return (
    <>
      <Drawer open={isMobileDrawerOpen} onOpenChange={setIsMobileDrawerOpen}>
        <DrawerContent className="max-h-[90dvh] px-4 pb-10">
          <DrawerHeader className="text-left px-0 pt-4 pb-2">
            <DrawerTitle className="font-semibold text-lg">Detalle de Meta</DrawerTitle>
            <DrawerDescription className="text-xs text-muted-foreground">
              Progreso, hitos y aportaciones
            </DrawerDescription>
          </DrawerHeader>
          {selectedGoal && (
            <GoalInspectorContent
              key={selectedGoal.id}
              goal={selectedGoal}
              goals={goals}
              accounts={accounts}
              transactions={transactions}
              onClose={() => setIsMobileDrawerOpen(false)}
              onEdit={() => {
                setIsMobileDrawerOpen(false);
                setEditingGoal(selectedGoal);
              }}
              onDelete={() => {
                setIsMobileDrawerOpen(false);
                setDeleteGoal(selectedGoal);
              }}
              onTogglePin={() => updateGoal(selectedGoal.id, { pinned: !selectedGoal.pinned })}
              onContribute={(amt, date, acc) => contributeGoal(selectedGoal.id, amt, date, acc)}
              onOpenSpend={() => {
                setIsMobileDrawerOpen(false);
                setSpendGoal(selectedGoal);
              }}
              onOpenFinalize={() => {
                setIsMobileDrawerOpen(false);
                setFinalizeGoalTarget(selectedGoal);
              }}
              onReopen={async () => {
                await reopenGoal(selectedGoal.id);
                toast.success("Meta reabierta");
              }}
            />
          )}
        </DrawerContent>
      </Drawer>

      <SpendGoalDialog
        open={!!spendGoal}
        onOpenChange={(v) => !v && setSpendGoal(null)}
        goal={spendGoal}
        goals={goals}
        accounts={accounts}
        transactions={transactions}
        onSpend={spendFromGoal}
        onUploadReceipt={uploadReceipt}
      />

      <FinalizeGoalDialog
        open={!!finalizeGoalTarget}
        onOpenChange={(v) => !v && setFinalizeGoalTarget(null)}
        goal={finalizeGoalTarget}
        goals={goals}
        accounts={accounts}
        transactions={transactions}
        onFinalize={finalizeGoal}
      />

      <Dialog
        open={openGoalModal || !!editingGoal}
        onOpenChange={(v) => {
          if (!v) {
            setOpenGoalModal(false);
            setEditingGoal(null);
          }
        }}
      >
        <DialogContent className="rounded-xl max-h-[90dvh] overflow-y-auto p-5">
          <DialogHeader>
            <DialogTitle className="font-semibold text-lg">
              {editingGoal ? "Editar meta" : "Nueva meta de ahorro"}
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              Define el objetivo, fecha límite y carpeta organizadora
            </DialogDescription>
          </DialogHeader>
          <GoalForm
            initial={editingGoal}
            folders={goalFolders}
            defaultFolderId={
              selectedFolderId === "uncategorized" || !selectedFolderId ? undefined : selectedFolderId
            }
            onSave={async (g) => {
              try {
                if (editingGoal) {
                  await updateGoal(editingGoal.id, g);
                  toast.success("Meta actualizada");
                } else {
                  await addGoal(g);
                  toast.success("Meta creada");
                }
                setOpenGoalModal(false);
                setEditingGoal(null);
              } catch (e: unknown) {
                toast.error(e instanceof Error ? e.message : "Ocurrió un error");
              }
            }}
          />
        </DialogContent>
      </Dialog>

      <Dialog
        open={openFolderModal || !!editingFolder}
        onOpenChange={(v) => {
          if (!v) {
            setOpenFolderModal(false);
            setEditingFolder(null);
          }
        }}
      >
        <DialogContent className="rounded-xl max-h-[90dvh] overflow-y-auto p-5">
          <DialogHeader>
            <DialogTitle className="font-semibold text-lg">
              {editingFolder?.id ? "Editar carpeta" : "Nueva carpeta"}
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              Organiza tus metas en grupos temáticos
            </DialogDescription>
          </DialogHeader>
          <FolderForm
            initial={editingFolder}
            onSave={async (f) => {
              try {
                if (editingFolder?.id) {
                  await updateGoalFolder(editingFolder.id, f);
                  toast.success("Carpeta actualizada");
                } else {
                  await addGoalFolder(f);
                  toast.success("Carpeta creada");
                }
                setOpenFolderModal(false);
                setEditingFolder(null);
              } catch (e: unknown) {
                toast.error(e instanceof Error ? e.message : "Ocurrió un error");
              }
            }}
          />
        </DialogContent>
      </Dialog>

      <ElegantConfirm
        open={!!deleteGoal}
        onOpenChange={(v) => !v && setDeleteGoal(null)}
        title="¿Eliminar meta?"
        description={
          <span className="text-sm text-muted-foreground">
            ¿Estás seguro de eliminar la meta{" "}
            <span className="font-bold text-foreground">"{deleteGoal?.name}"</span>? Esta acción no se
            puede deshacer.
          </span>
        }
        onConfirm={async () => {
          if (deleteGoal) {
            try {
              await removeGoal(deleteGoal.id);
              toast.success("Meta eliminada");
              if (selectedId === deleteGoal.id) setSelectedId(null);
            } catch (e: unknown) {
              toast.error(e instanceof Error ? e.message : "Error al eliminar");
            }
            setDeleteGoal(null);
          }
        }}
        icon={Trash2}
        iconColor="bg-destructive"
      />

      <ElegantConfirm
        open={!!deleteFolder}
        onOpenChange={(v) => !v && setDeleteFolder(null)}
        title="¿Eliminar carpeta?"
        description={
          <span className="text-sm text-muted-foreground">
            ¿Estás seguro de eliminar la carpeta{" "}
            <span className="font-bold text-foreground">"{deleteFolder?.name}"</span>? Las metas no se
            eliminarán, solo quedarán sin carpeta organizadora.
          </span>
        }
        onConfirm={async () => {
          if (deleteFolder) {
            try {
              await removeGoalFolder(deleteFolder.id);
              toast.success("Carpeta eliminada");
              if (selectedFolderId === deleteFolder.id) setSelectedFolderId(null);
            } catch (e: unknown) {
              toast.error(e instanceof Error ? e.message : "Error al eliminar la carpeta");
            }
            setDeleteFolder(null);
          }
        }}
        icon={Trash2}
        iconColor="bg-destructive"
      />
    </>
  );
}
