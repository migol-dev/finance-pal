import { toast } from "sonner";
import { Account, Goal, fmt } from "@/lib/finance";
import { prepareReceiptImage, type PreparedReceipt } from "@/lib/receipt-pipeline";
import { ReceiptPreview } from "@/components/app/ReceiptPreview";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ChevronDown, Upload } from "lucide-react";

export function CoverageStatus({
  parsedAmount,
  availableAmount,
}: {
  parsedAmount: number;
  availableAmount: number;
}) {
  if (parsedAmount <= 0) return null;
  if (parsedAmount <= availableAmount) {
    return (
      <p className="text-[11px] text-success font-medium">
        Cubierto 100% con tu meta · Quedarán{" "}
        <span className="font-mono-tabular font-semibold">
          {fmt(Math.max(0, availableAmount - parsedAmount))}
        </span>{" "}
        disponibles
      </p>
    );
  }
  return (
    <p className="text-[11px] text-warning font-medium">
      Tu meta cubre <span className="font-mono-tabular font-semibold">{fmt(availableAmount)}</span> y los{" "}
      <span className="font-mono-tabular font-semibold">{fmt(parsedAmount - availableAmount)}</span> restantes saldrán de tu cuenta
    </p>
  );
}

export function CreditSettlementSection({
  fundedAmount,
  settlement,
  onChange,
  hasInstallments,
}: {
  fundedAmount: number;
  settlement: "release_to_liquid" | "pay_card_now";
  onChange: (value: "release_to_liquid" | "pay_card_now") => void;
  hasInstallments: boolean;
}) {
  const btnCls = (active: boolean) =>
    `min-h-[44px] text-left px-3 py-2 rounded-lg border text-xs transition-colors duration-200 motion-reduce:transition-none ${
      active ? "border-primary bg-primary/5 font-medium text-foreground" : "border-border-subtle text-muted-foreground hover:bg-muted/30"
    }`;

  return (
    <div className="space-y-1.5 pt-2 border-t border-border-subtle">
      <p className="text-[11px] font-medium text-foreground">
        Destino del ahorro apartado ({fmt(fundedAmount)})
      </p>
      <div className="grid grid-cols-1 gap-1.5">
        <button type="button" onClick={() => onChange("release_to_liquid")} className={btnCls(settlement === "release_to_liquid")}>
          Liberar a mi cuenta disponible (para corte o mensualidades)
        </button>
        {!hasInstallments && (
          <button type="button" onClick={() => onChange("pay_card_now")} className={btnCls(settlement === "pay_card_now")}>
            Abonar directo a esta tarjeta ahora mismo
          </button>
        )}
      </div>
    </div>
  );
}

function SurplusPicker({
  surplusAction,
  onSurplusAction,
  surplusAccountId,
  onSurplusAccount,
  surplusTargetGoalId,
  onSurplusTargetGoal,
  liquidAccounts,
  activeGoals,
  remaining,
}: {
  surplusAction: "return_to_account" | "transfer_to_goal" | "keep";
  onSurplusAction: (v: "return_to_account" | "transfer_to_goal" | "keep") => void;
  surplusAccountId: string;
  onSurplusAccount: (id: string) => void;
  surplusTargetGoalId: string;
  onSurplusTargetGoal: (id: string) => void;
  liquidAccounts: Account[];
  activeGoals: Goal[];
  remaining: number;
}) {
  return (
    <div className="space-y-2 pl-5">
      <p className="text-[11px] text-muted-foreground">
        Sobrante: <span className="font-mono-tabular font-semibold text-success">{fmt(remaining)}</span>
      </p>
      <Select value={surplusAction} onValueChange={(v) => onSurplusAction(v as "return_to_account" | "transfer_to_goal" | "keep")}>
        <SelectTrigger className="h-9 text-xs rounded-lg"><SelectValue /></SelectTrigger>
        <SelectContent>
          <SelectItem value="return_to_account" className="text-xs">Devolver a disponible</SelectItem>
          {activeGoals.length > 0 && <SelectItem value="transfer_to_goal" className="text-xs">Mover a otra meta activa</SelectItem>}
          <SelectItem value="keep" className="text-xs">Dejar disponible en la meta</SelectItem>
        </SelectContent>
      </Select>
      {surplusAction === "return_to_account" && liquidAccounts.length > 0 && (
        <Select value={surplusAccountId} onValueChange={onSurplusAccount}>
          <SelectTrigger className="h-9 text-xs rounded-lg"><SelectValue placeholder="Cuenta destino" /></SelectTrigger>
          <SelectContent>
            {liquidAccounts.map((a) => <SelectItem key={a.id} value={a.id} className="text-xs">{a.name}</SelectItem>)}
          </SelectContent>
        </Select>
      )}
      {surplusAction === "transfer_to_goal" && activeGoals.length > 0 && (
        <Select value={surplusTargetGoalId} onValueChange={onSurplusTargetGoal}>
          <SelectTrigger className="h-9 text-xs rounded-lg"><SelectValue placeholder="Meta destino" /></SelectTrigger>
          <SelectContent>
            {activeGoals.map((g) => <SelectItem key={g.id} value={g.id} className="text-xs">{g.name}</SelectItem>)}
          </SelectContent>
        </Select>
      )}
    </div>
  );
}

export function FinalizeAfterSection(props: {
  finalizeAfter: boolean;
  onToggleFinalize: (v: boolean) => void;
  surplusAction: "return_to_account" | "transfer_to_goal" | "keep";
  onSurplusAction: (v: "return_to_account" | "transfer_to_goal" | "keep") => void;
  surplusAccountId: string;
  onSurplusAccount: (id: string) => void;
  surplusTargetGoalId: string;
  onSurplusTargetGoal: (id: string) => void;
  liquidAccounts: Account[];
  activeGoals: Goal[];
  remaining: number;
}) {
  return (
    <div className="space-y-2 pt-2 border-t border-border-subtle">
      <label className="flex items-center gap-2 text-xs font-medium text-foreground cursor-pointer min-h-[40px]">
        <input
          type="checkbox"
          checked={props.finalizeAfter}
          onChange={(e) => props.onToggleFinalize(e.target.checked)}
          className="rounded border-border-subtle"
        />
        <span>Ya compré todo lo de esta meta (finalizar)</span>
      </label>
      {props.finalizeAfter && props.remaining > 0.005 && <SurplusPicker {...props} />}
    </div>
  );
}

function ReceiptUploadField({
  receipt,
  onReceipt,
}: {
  receipt: string | undefined;
  onReceipt: (v: string | undefined, prepared?: PreparedReceipt) => void;
}) {
  const handleChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const prepared = await prepareReceiptImage(file);
      onReceipt(prepared.dataUrl, prepared);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo procesar el comprobante");
    }
  };
  return (
    <div>
      <Label htmlFor="spend-receipt" className="text-[11px]">Comprobante (opcional)</Label>
      <label
        htmlFor="spend-receipt"
        className="flex items-center justify-center gap-2 min-h-[44px] sm:min-h-[36px] px-3 rounded-lg border border-dashed border-border-subtle bg-surface-subtle hover:bg-muted/50 text-xs text-muted-foreground cursor-pointer mt-1"
      >
        <Upload className="size-3.5 text-primary shrink-0" strokeWidth={1.75} aria-hidden="true" />
        <span>{receipt ? "Cambiar comprobante" : "Subir foto o recibo"}</span>
        <input id="spend-receipt" type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={handleChange} />
      </label>
      {receipt && <ReceiptPreview receipt={receipt} compact className="mt-2" onRemove={() => onReceipt(undefined, undefined)} />}
    </div>
  );
}

export function AdvancedSpendOptions({
  open,
  onToggle,
  note,
  onNote,
  receipt,
  onReceipt,
  countInBudget,
  onCountInBudget,
}: {
  open: boolean;
  onToggle: () => void;
  note: string;
  onNote: (v: string) => void;
  receipt: string | undefined;
  onReceipt: (v: string | undefined, prepared?: PreparedReceipt) => void;
  countInBudget: boolean;
  onCountInBudget: (v: boolean) => void;
}) {
  return (
    <div className="pt-2 border-t border-border-subtle space-y-2.5">
      <button type="button" aria-expanded={open} onClick={onToggle} className="flex min-h-[44px] sm:min-h-[40px] w-full items-center justify-between text-xs font-medium text-muted-foreground hover:text-foreground">
        <span>Más opciones (recibo, nota, presupuesto)</span>
        <ChevronDown className={`size-4 transition-transform duration-200 motion-reduce:transition-none ${open ? "rotate-180" : ""}`} strokeWidth={1.75} aria-hidden="true" />
      </button>
      {open && (
        <div className="space-y-3 pb-1">
          <div>
            <Label htmlFor="spend-note" className="text-[11px]">Nota (opcional)</Label>
            <Input id="spend-note" value={note} onChange={(e) => onNote(e.target.value)} placeholder="Ej. Tienda, garantía o referencia" className="h-10 sm:h-9 text-xs rounded-lg mt-1" />
          </div>
          <ReceiptUploadField receipt={receipt} onReceipt={onReceipt} />
          <label className="flex items-center gap-2 text-xs text-foreground cursor-pointer min-h-[44px] sm:min-h-[36px]">
            <input type="checkbox" checked={countInBudget} onChange={(e) => onCountInBudget(e.target.checked)} className="rounded border-border-subtle" />
            <span>Contar también en mi presupuesto mensual</span>
          </label>
        </div>
      )}
    </div>
  );
}
