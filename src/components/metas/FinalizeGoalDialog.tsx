import { useMemo, useState } from "react";
import { toast } from "sonner";
import {
  Account,
  Goal,
  Transaction,
  analyzeGoalFundingPool,
  fmt,
  fromCents,
  getGoalLifecycleState,
} from "@/lib/finance";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ArrowRightLeft, CheckCircle2, Wallet } from "lucide-react";
import type { FinalizeGoalInput } from "@/store/slices/goal-slice";

interface FinalizeGoalDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  goal: Goal | null;
  goals: Goal[];
  accounts: Account[];
  transactions: Transaction[];
  onFinalize: (input: FinalizeGoalInput) => Promise<void>;
}

type SurplusChoice = "return_to_account" | "transfer_to_goal" | "keep";

const OPTION_BASE =
  "w-full min-h-[48px] text-left p-3 rounded-xl border transition-colors duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none";

function optionClass(active: boolean): string {
  return `${OPTION_BASE} ${active ? "border-primary bg-primary/5" : "border-border-subtle hover:bg-muted/30"}`;
}

function SummaryStrip({ saved, spent, surplus }: { saved: number; spent: number; surplus: number }) {
  return (
    <dl className="grid grid-cols-3 gap-2 py-3 border-y border-border-subtle text-center">
      <div>
        <dt className="text-[11px] text-muted-foreground">Ahorrado</dt>
        <dd className="font-mono-tabular text-sm font-bold text-foreground mt-0.5">{fmt(saved)}</dd>
      </div>
      <div>
        <dt className="text-[11px] text-muted-foreground">Gastado</dt>
        <dd className="font-mono-tabular text-sm font-bold text-foreground mt-0.5">{fmt(spent)}</dd>
      </div>
      <div>
        <dt className="text-[11px] text-muted-foreground">Sobrante</dt>
        <dd className="font-mono-tabular text-sm font-bold text-success mt-0.5">{fmt(surplus)}</dd>
      </div>
    </dl>
  );
}

function ReturnAccountOption({
  active,
  onSelect,
  surplus,
  liquidAccounts,
  accountId,
  onAccountChange,
}: {
  active: boolean;
  onSelect: () => void;
  surplus: number;
  liquidAccounts: Account[];
  accountId: string;
  onAccountChange: (id: string) => void;
}) {
  return (
    <>
      <button type="button" onClick={onSelect} className={`${optionClass(active)} flex items-start gap-2.5`}>
        <Wallet className="size-4 text-primary shrink-0 mt-0.5" strokeWidth={1.75} aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold text-foreground">Devolver a mi dinero disponible</p>
          <p className="text-[11px] text-muted-foreground">Regresa {fmt(surplus)} a una cuenta líquida.</p>
        </div>
      </button>
      {active && liquidAccounts.length > 0 && (
        <div className="pl-6">
          <Select value={accountId} onValueChange={onAccountChange}>
            <SelectTrigger className="h-10 text-xs rounded-lg">
              <SelectValue placeholder="Elige cuenta destino" />
            </SelectTrigger>
            <SelectContent>
              {liquidAccounts.map((a) => (
                <SelectItem key={a.id} value={a.id} className="text-xs">{a.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}
    </>
  );
}

function TransferGoalOption({
  active,
  onSelect,
  activeGoals,
  targetGoalId,
  onTargetGoalChange,
  surplus,
}: {
  active: boolean;
  onSelect: () => void;
  activeGoals: Goal[];
  targetGoalId: string;
  onTargetGoalChange: (id: string) => void;
  surplus: number;
}) {
  const targetGoal = activeGoals.find((g) => g.id === targetGoalId);
  const previewPct =
    targetGoal && targetGoal.target > 0
      ? Math.min(100, Math.round(((targetGoal.saved + surplus) / targetGoal.target) * 100))
      : 0;
  return (
    <>
      <button type="button" onClick={onSelect} className={`${optionClass(active)} flex items-start gap-2.5`}>
        <ArrowRightLeft className="size-4 text-primary shrink-0 mt-0.5" strokeWidth={1.75} aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold text-foreground">Impulsar otra meta activa</p>
          <p className="text-[11px] text-muted-foreground">Sin duplicar tu ahorro del mes.</p>
        </div>
      </button>
      {active && (
        <div className="pl-6 space-y-1.5">
          <Select value={targetGoalId} onValueChange={onTargetGoalChange}>
            <SelectTrigger className="h-10 text-xs rounded-lg">
              <SelectValue placeholder="Selecciona meta destino" />
            </SelectTrigger>
            <SelectContent>
              {activeGoals.map((g) => (
                <SelectItem key={g.id} value={g.id} className="text-xs">{g.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          {targetGoal && (
            <p className="text-[11px] text-success font-mono-tabular">
              {targetGoal.name} pasará al {previewPct}% de avance
            </p>
          )}
        </div>
      )}
    </>
  );
}

function useFinalizeAction(
  goal: Goal,
  surplus: number,
  choice: SurplusChoice,
  accountId: string,
  targetGoalId: string,
  onFinalize: FinalizeGoalDialogProps["onFinalize"],
  onClose: () => void,
) {
  const [isSaving, setIsSaving] = useState(false);
  const confirm = async () => {
    if (surplus > 0 && choice === "keep") return onClose();
    if (surplus > 0 && choice === "transfer_to_goal" && !targetGoalId) {
      toast.error("Elige una meta destino");
      return;
    }
    const surplusAction: FinalizeGoalInput["surplusAction"] = surplus > 0 && choice !== "keep" ? choice : "none";
    setIsSaving(true);
    try {
      await onFinalize({
        goalId: goal.id,
        surplusAction,
        surplusAccountId: surplusAction === "return_to_account" ? accountId || undefined : undefined,
        surplusTargetGoalId: surplusAction === "transfer_to_goal" ? targetGoalId : undefined,
      });
      toast.success(`Meta "${goal.name}" finalizada`);
      onClose();
    } catch {
      toast.error("No se pudo finalizar la meta");
    } finally {
      setIsSaving(false);
    }
  };
  return { isSaving, confirm };
}

function SurplusChoiceList(props: {
  surplus: number;
  choice: SurplusChoice;
  onChoice: (c: SurplusChoice) => void;
  liquidAccounts: Account[];
  accountId: string;
  onAccountChange: (id: string) => void;
  activeGoals: Goal[];
  targetGoalId: string;
  onTargetGoalChange: (id: string) => void;
}) {
  if (props.surplus <= 0) {
    return <p className="text-xs text-muted-foreground text-center py-2">Todo tu ahorro fue utilizado en tu objetivo. ¡Felicidades!</p>;
  }
  return (
    <div className="space-y-2.5">
      <p className="text-xs font-medium text-foreground">¿Qué quieres hacer con el sobrante?</p>
      <ReturnAccountOption active={props.choice === "return_to_account"} onSelect={() => props.onChoice("return_to_account")} surplus={props.surplus} liquidAccounts={props.liquidAccounts} accountId={props.accountId} onAccountChange={props.onAccountChange} />
      {props.activeGoals.length > 0 && (
        <TransferGoalOption active={props.choice === "transfer_to_goal"} onSelect={() => props.onChoice("transfer_to_goal")} activeGoals={props.activeGoals} targetGoalId={props.targetGoalId} onTargetGoalChange={props.onTargetGoalChange} surplus={props.surplus} />
      )}
      <button type="button" onClick={() => props.onChoice("keep")} className={optionClass(props.choice === "keep")}>
        <p className="text-xs font-semibold text-foreground">Dejar disponible para futuros extras</p>
        <p className="text-[11px] text-muted-foreground">Mantiene la meta abierta sin mover el sobrante.</p>
      </button>
    </div>
  );
}

function FinalizeBody({
  goal,
  goals,
  accounts,
  transactions,
  onFinalize,
  onClose,
}: Omit<FinalizeGoalDialogProps, "open" | "onOpenChange"> & { goal: Goal; onClose: () => void }) {
  const pool = useMemo(() => analyzeGoalFundingPool(goal, transactions, accounts), [goal, transactions, accounts]);
  const liquidAccounts = useMemo(() => accounts.filter((a) => a.type !== "credit_card"), [accounts]);
  const activeGoals = useMemo(() => goals.filter((g) => g.id !== goal.id && getGoalLifecycleState(g) === "active"), [goals, goal.id]);
  const [choice, setChoice] = useState<SurplusChoice>("return_to_account");
  const [surplusAccountId, setSurplusAccountId] = useState(liquidAccounts[0]?.id ?? "");
  const [targetGoalId, setTargetGoalId] = useState(activeGoals[0]?.id ?? "");
  const surplus = fromCents(pool.availableInGoalCents);
  const resolvedAccountId = surplusAccountId || liquidAccounts[0]?.id || "";
  const resolvedTargetId = targetGoalId || activeGoals[0]?.id || "";
  const { isSaving, confirm } = useFinalizeAction(goal, surplus, choice, resolvedAccountId, resolvedTargetId, onFinalize, onClose);
  const confirmLabel = isSaving ? "Guardando..." : choice === "keep" && surplus > 0 ? "Dejar abierta" : "Confirmar cierre";

  return (
    <div className="space-y-4">
      <SummaryStrip saved={fromCents(pool.historicalSavedCents)} spent={fromCents(pool.spentFromGoalCents)} surplus={surplus} />
      <SurplusChoiceList
        surplus={surplus}
        choice={choice}
        onChoice={setChoice}
        liquidAccounts={liquidAccounts}
        accountId={resolvedAccountId}
        onAccountChange={setSurplusAccountId}
        activeGoals={activeGoals}
        targetGoalId={resolvedTargetId}
        onTargetGoalChange={setTargetGoalId}
      />
      <div className="flex justify-end gap-2 pt-2 border-t border-border-subtle">
        <Button type="button" variant="outline" onClick={onClose} className="min-h-[48px] sm:min-h-[40px] text-xs rounded-lg">Cancelar</Button>
        <Button type="button" disabled={isSaving} onClick={confirm} className="min-h-[48px] sm:min-h-[40px] text-xs rounded-lg font-medium active:scale-[0.98]">{confirmLabel}</Button>
      </div>
    </div>
  );
}

export function FinalizeGoalDialog(props: FinalizeGoalDialogProps) {
  if (!props.goal) return null;
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent className="rounded-xl max-w-md max-h-[90dvh] overflow-y-auto p-5">
        <DialogHeader>
          <DialogTitle className="font-semibold text-lg flex items-center gap-2">
            <CheckCircle2 className="size-5 text-success shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span>Finalizar meta</span>
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            Conservas tu logro del 100% en el historial de "{props.goal.name}".
          </DialogDescription>
        </DialogHeader>
        <FinalizeBody {...props} goal={props.goal} onClose={() => props.onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}
