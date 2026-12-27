import { useEffect, useMemo, useState, type FormEvent } from "react";
import { toast } from "sonner";
import {
  Account,
  Goal,
  Transaction,
  analyzeGoalFundingPool,
  fmt,
  fromCents,
  getGoalLifecycleState,
  resolveFirstBillingMonth,
  type InstallmentMeta,
} from "@/lib/finance";
import { resolvePaymentMethodForAccount } from "@/lib/payment-method-rules";
import { isSupabaseEnabled } from "@/lib/supabase";
import type { PreparedReceipt } from "@/lib/receipt-pipeline";
import { normalizeUrl } from "@/pages/metas/types";
import { CategorySelectWithCreate } from "@/components/app/CategorySelectWithCreate";
import { InstallmentFields } from "@/components/movimientos/InstallmentFields";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { ExternalLink } from "lucide-react";
import type { SpendFromGoalInput } from "@/store/slices/goal-slice";
import { localDateNow } from "./goal-helpers";
import {
  AdvancedSpendOptions,
  CoverageStatus,
  CreditSettlementSection,
  FinalizeAfterSection,
} from "./SpendGoalSections";

interface SpendGoalDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  goal: Goal | null;
  goals: Goal[];
  accounts: Account[];
  transactions: Transaction[];
  onSpend: (input: SpendFromGoalInput) => Promise<string | null>;
  onUploadReceipt?: (input: { transactionId: string; file: File | Blob | string; mimeType: string }) => Promise<unknown>;
}

function useIsMobileViewport(): boolean {
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth < 640 : false,
  );
  useEffect(() => {
    if (typeof window === "undefined") return;
    const onResize = () => setIsMobile(window.innerWidth < 640);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);
  return isMobile;
}

function buildOptionalInstallments(
  dateObj: Date,
  selectedAccount: Account | undefined,
  months: number,
  alreadyPaidCount: number,
  totalAmount: number,
): InstallmentMeta | undefined {
  if (selectedAccount?.type !== "credit_card" || months <= 1) return undefined;
  return {
    months,
    totalAmount,
    ...(alreadyPaidCount > 0 ? { alreadyPaidCount } : {}),
    firstBillingMonth: resolveFirstBillingMonth(dateObj, selectedAccount.creditCard?.cutDay),
  };
}

function buildSurplusFields(params: {
  finalizeAfter: boolean;
  surplusAction: "return_to_account" | "transfer_to_goal" | "keep";
  surplusAccountId: string;
  surplusTargetGoalId: string;
}): Pick<SpendFromGoalInput, "finalizeAfter" | "surplusAction" | "surplusAccountId" | "surplusTargetGoalId"> {
  if (!params.finalizeAfter) return { finalizeAfter: false };
  return {
    finalizeAfter: true,
    surplusAction: params.surplusAction,
    surplusAccountId: params.surplusAction === "return_to_account" ? params.surplusAccountId || undefined : undefined,
    surplusTargetGoalId: params.surplusAction === "transfer_to_goal" ? params.surplusTargetGoalId || undefined : undefined,
  };
}

function buildSpendPayload(params: {
  goalId: string;
  concept: string;
  parsedAmount: number;
  category: string;
  date: string;
  selectedAccount?: Account;
  accountId: string;
  installmentMonths: number;
  alreadyPaidCount: number;
  cardSettlement: "release_to_liquid" | "pay_card_now";
  note: string;
  receipt?: string;
  countInBudget: boolean;
  finalizeAfter: boolean;
  surplusAction: "return_to_account" | "transfer_to_goal" | "keep";
  surplusAccountId: string;
  surplusTargetGoalId: string;
}): SpendFromGoalInput {
  const dateObj = new Date(`${params.date}T12:00:00`);
  const installments = buildOptionalInstallments(
    dateObj, params.selectedAccount, params.installmentMonths, params.alreadyPaidCount, params.parsedAmount,
  );
  const canPayNow = params.selectedAccount?.type === "credit_card" && !installments;

  return {
    goalId: params.goalId,
    concept: params.concept.trim(),
    amount: params.parsedAmount,
    category: params.category,
    date: dateObj.toISOString(),
    accountId: params.accountId || undefined,
    paymentMethod: resolvePaymentMethodForAccount(params.selectedAccount),
    note: params.note.trim() || undefined,
    receipt: params.receipt,
    installments,
    countInBudget: params.countInBudget,
    creditCardSettlement: canPayNow ? params.cardSettlement : "release_to_liquid",
    ...buildSurplusFields(params),
  };
}

function useSpendGoalFormState(goal: Goal, goals: Goal[], accounts: Account[], transactions: Transaction[]) {
  const pool = useMemo(() => analyzeGoalFundingPool(goal, transactions, accounts), [goal, transactions, accounts]);
  const availableAmount = fromCents(pool.availableInGoalCents);
  const liquidAccounts = useMemo(() => accounts.filter((a) => a.type !== "credit_card"), [accounts]);
  const activeGoals = useMemo(() => goals.filter((g) => g.id !== goal.id && getGoalLifecycleState(g) === "active"), [goals, goal.id]);
  const [concept, setConcept] = useState(pool.linkedExpenses.length === 0 ? goal.name : "");
  const [amount, setAmount] = useState(availableAmount > 0 ? String(availableAmount) : "");
  const [category, setCategory] = useState("Compras");
  const [date, setDate] = useState(localDateNow());
  const [accountId, setAccountId] = useState(accounts[0]?.id ?? "");
  const [installmentMonths, setInstallmentMonths] = useState(1);
  const [alreadyPaidCount, setAlreadyPaidCount] = useState(0);
  const [cardSettlement, setCardSettlement] = useState<"release_to_liquid" | "pay_card_now">("release_to_liquid");
  const [finalizeAfter, setFinalizeAfter] = useState(false);
  const [surplusAction, setSurplusAction] = useState<"return_to_account" | "transfer_to_goal" | "keep">("return_to_account");
  const [surplusAccountId, setSurplusAccountId] = useState(liquidAccounts[0]?.id ?? "");
  const [surplusTargetGoalId, setSurplusTargetGoalId] = useState(activeGoals[0]?.id ?? "");
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [note, setNote] = useState("");
  const [receipt, setReceipt] = useState<string | undefined>(undefined);
  const [preparedReceipt, setPreparedReceipt] = useState<PreparedReceipt | undefined>(undefined);
  const [countInBudget, setCountInBudget] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  return {
    availableAmount, liquidAccounts, activeGoals, concept, setConcept, amount, setAmount,
    category, setCategory, date, setDate, accountId, setAccountId,
    installmentMonths, setInstallmentMonths, alreadyPaidCount, setAlreadyPaidCount,
    cardSettlement, setCardSettlement, finalizeAfter, setFinalizeAfter,
    surplusAction, setSurplusAction, surplusAccountId, setSurplusAccountId,
    surplusTargetGoalId, setSurplusTargetGoalId, showAdvanced, setShowAdvanced,
    note, setNote, receipt, setReceipt, preparedReceipt, setPreparedReceipt, countInBudget, setCountInBudget, isSaving, setIsSaving,
  };
}

function AmountHeader({ availableAmount, onSet }: { availableAmount: number; onSet: (v: string) => void }) {
  return (
    <div className="flex items-center justify-between">
      <Label htmlFor="spend-amount" className="text-xs">Monto ($)</Label>
      {availableAmount > 0 && (
        <div className="flex items-center gap-1.5">
          <button type="button" onClick={() => onSet(String(Math.round(availableAmount * 50) / 100))} className="min-h-[44px] min-w-[44px] sm:min-h-[32px] sm:min-w-[36px] px-2 rounded bg-surface-subtle border border-border-subtle text-[10px] font-mono-tabular font-medium hover:bg-muted">50%</button>
          <button type="button" onClick={() => onSet(String(availableAmount))} className="min-h-[44px] min-w-[44px] sm:min-h-[32px] sm:min-w-[36px] px-2 rounded bg-surface-subtle border border-border-subtle text-[10px] font-mono-tabular font-medium hover:bg-muted">Todo</button>
        </div>
      )}
    </div>
  );
}

function AvailableHeader({ availableAmount, purchaseUrl }: { availableAmount: number; purchaseUrl?: string }) {
  return (
    <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-border-subtle">
      <div>
        <span className="text-[11px] text-muted-foreground block">Disponible en esta meta</span>
        <span className="font-mono-tabular text-xl font-bold text-foreground">{fmt(availableAmount)}</span>
      </div>
      {purchaseUrl && (
        <a href={purchaseUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">
          <ExternalLink className="size-3.5" strokeWidth={1.75} aria-hidden="true" /><span>Link de compra</span>
        </a>
      )}
    </div>
  );
}

function SpendGoalFooter({ isSaving, onClose }: { isSaving: boolean; onClose: () => void }) {
  return (
    <div className="flex justify-end gap-2 pt-3 border-t border-border-subtle shrink-0">
      <Button type="button" variant="outline" onClick={onClose} className="min-h-[48px] sm:min-h-[40px] text-xs rounded-lg">Cancelar</Button>
      <Button type="submit" form="spend-goal-form" disabled={isSaving} className="min-h-[48px] sm:min-h-[40px] text-xs rounded-lg font-medium active:scale-[0.98]">{isSaving ? "Registrando..." : "Registrar gasto"}</Button>
    </div>
  );
}

function syncSpendReceipt(
  txId: string | null,
  prepared: PreparedReceipt | undefined,
  upload?: SpendGoalDialogProps["onUploadReceipt"],
): void {
  if (!txId || !prepared || !upload || !isSupabaseEnabled) return;
  void upload({ transactionId: txId, file: prepared.blob, mimeType: prepared.mimeType }).catch(() => {
    // Mantiene respaldo local comprimido en la transacción si falla la subida
  });
}

function SpendGoalForm({
  goal, goals, accounts, transactions, onSpend, onUploadReceipt, onClose, onSavingChange,
}: Omit<SpendGoalDialogProps, "open" | "onOpenChange"> & { goal: Goal; onClose: () => void; onSavingChange: (v: boolean) => void }) {
  const s = useSpendGoalFormState(goal, goals, accounts, transactions);
  const selectedAccount = accounts.find((a) => a.id === s.accountId);
  const isCard = selectedAccount?.type === "credit_card";
  const parsedAmount = parseFloat(s.amount) || 0;
  const remaining = Math.max(0, s.availableAmount - parsedAmount);
  const fundedPreview = Math.min(Math.max(0, parsedAmount), s.availableAmount);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) return void toast.error("Ingresa un monto válido mayor a 0");
    if (!s.concept.trim()) return void toast.error("Ingresa el concepto del gasto");
    s.setIsSaving(true);
    onSavingChange(true);
    try {
      const txId = await onSpend(buildSpendPayload({ ...s, goalId: goal.id, parsedAmount, selectedAccount, surplusAccountId: s.surplusAccountId || s.liquidAccounts[0]?.id || "", surplusTargetGoalId: s.surplusTargetGoalId || s.activeGoals[0]?.id || "" }));
      syncSpendReceipt(txId, s.preparedReceipt, onUploadReceipt);
      toast.success(`Gasto de ${fmt(parsedAmount)} registrado desde "${goal.name}"`);
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo registrar el gasto de la meta");
    } finally { s.setIsSaving(false); onSavingChange(false); }
  };

  return (
    <form id="spend-goal-form" onSubmit={handleSubmit} className="space-y-3.5 text-xs pb-1">
      <AvailableHeader availableAmount={s.availableAmount} purchaseUrl={normalizeUrl(goal.purchaseUrl)} />
      <div><Label htmlFor="spend-concept" className="text-xs">Concepto</Label><Input id="spend-concept" value={s.concept} onChange={(e) => s.setConcept(e.target.value)} placeholder="Ej. Vuelos, Laptop, Hotel" className="h-10 text-xs rounded-lg mt-1" /></div>
      <div className="space-y-1.5">
        <AmountHeader availableAmount={s.availableAmount} onSet={s.setAmount} />
        <Input id="spend-amount" type="number" step="0.01" inputMode="decimal" value={s.amount} onChange={(e) => s.setAmount(e.target.value)} placeholder="0.00" className="h-11 text-base font-bold font-mono-tabular rounded-lg" />
        <CoverageStatus parsedAmount={parsedAmount} availableAmount={s.availableAmount} />
      </div>
      <div className="grid grid-cols-2 gap-2.5">
        <div><Label htmlFor="spend-category" className="text-xs">Categoría</Label><div className="mt-1"><CategorySelectWithCreate value={s.category} onChange={s.setCategory} triggerClassName="h-10 text-xs rounded-lg" /></div></div>
        <div><Label htmlFor="spend-date" className="text-xs">Fecha</Label><Input id="spend-date" type="date" value={s.date} onChange={(e) => s.setDate(e.target.value)} className="h-10 text-xs rounded-lg mt-1" /></div>
      </div>
      <div>
        <Label htmlFor="spend-account" className="text-xs">Cuenta con la que pagaste</Label>
        <Select value={s.accountId} onValueChange={(v) => { s.setAccountId(v); s.setInstallmentMonths(1); s.setAlreadyPaidCount(0); }}>
          <SelectTrigger id="spend-account" className="h-10 text-xs rounded-lg mt-1"><SelectValue placeholder="Selecciona una cuenta" /></SelectTrigger>
          <SelectContent>{accounts.map((a) => <SelectItem key={a.id} value={a.id} className="text-xs">{a.name}</SelectItem>)}</SelectContent>
        </Select>
      </div>
      {isCard && (
        <>
          <InstallmentFields type="expense" account={selectedAccount} amount={parsedAmount} months={s.installmentMonths} alreadyPaidCount={s.alreadyPaidCount} onMonthsChange={s.setInstallmentMonths} onAlreadyPaidCountChange={s.setAlreadyPaidCount} />
          {fundedPreview > 0 && <CreditSettlementSection fundedAmount={fundedPreview} settlement={s.cardSettlement} onChange={s.setCardSettlement} hasInstallments={s.installmentMonths > 1} />}
        </>
      )}
      {parsedAmount > 0 && (
        <FinalizeAfterSection finalizeAfter={s.finalizeAfter} onToggleFinalize={s.setFinalizeAfter} surplusAction={s.surplusAction} onSurplusAction={s.setSurplusAction} surplusAccountId={s.surplusAccountId || s.liquidAccounts[0]?.id || ""} onSurplusAccount={s.setSurplusAccountId} surplusTargetGoalId={s.surplusTargetGoalId || s.activeGoals[0]?.id || ""} onSurplusTargetGoal={s.setSurplusTargetGoalId} liquidAccounts={s.liquidAccounts} activeGoals={s.activeGoals} remaining={remaining} />
      )}
      <AdvancedSpendOptions open={s.showAdvanced} onToggle={() => s.setShowAdvanced((v) => !v)} note={s.note} onNote={s.setNote} receipt={s.receipt} onReceipt={(v, p) => { s.setReceipt(v); s.setPreparedReceipt(p); }} countInBudget={s.countInBudget} onCountInBudget={s.setCountInBudget} />
    </form>
  );
}

export function SpendGoalDialog(props: SpendGoalDialogProps) {
  const isMobile = useIsMobileViewport();
  const [isSaving, setIsSaving] = useState(false);
  if (!props.goal) return null;
  const close = () => props.onOpenChange(false);

  if (isMobile) {
    return (
      <Drawer open={props.open} onOpenChange={props.onOpenChange}>
        <DrawerContent className="max-h-[92dvh] px-4 pb-5 flex flex-col">
          <DrawerHeader className="text-left px-0 pt-3 pb-2 shrink-0">
            <DrawerTitle className="font-semibold text-base">Registrar gasto de meta</DrawerTitle>
            <DrawerDescription className="text-xs text-muted-foreground">{props.goal.name}</DrawerDescription>
          </DrawerHeader>
          <div className="overflow-y-auto pr-0.5 flex-1">
            <SpendGoalForm {...props} goal={props.goal} onClose={close} onSavingChange={setIsSaving} />
          </div>
          <SpendGoalFooter isSaving={isSaving} onClose={close} />
        </DrawerContent>
      </Drawer>
    );
  }

  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent className="rounded-xl max-w-lg max-h-[90dvh] flex flex-col overflow-hidden p-5">
        <DialogHeader className="shrink-0">
          <DialogTitle className="font-semibold text-lg">Registrar gasto de meta</DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">{props.goal.name}</DialogDescription>
        </DialogHeader>
        <div className="overflow-y-auto pr-1 flex-1 min-h-0">
          <SpendGoalForm {...props} goal={props.goal} onClose={close} onSavingChange={setIsSaving} />
        </div>
        <SpendGoalFooter isSaving={isSaving} onClose={close} />
      </DialogContent>
    </Dialog>
  );
}
