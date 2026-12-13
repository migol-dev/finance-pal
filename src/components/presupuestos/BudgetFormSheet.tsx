import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CategorySelectWithCreate } from "@/components/app/CategorySelectWithCreate";
import { normalizeCategoryKey, type Budget } from "@/lib/budgets";
import { cn } from "@/lib/utils";

interface BudgetFormSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingBudget: Budget | null;
  existingBudgets: Budget[];
  onSave: (payload: { category: string; amount: number; alertThresholds: number[] }) => Promise<void>;
}

const WARNING_THRESHOLD_OPTIONS = [70, 80, 90] as const;

function validateBudgetDraft(
  category: string,
  amountStr: string,
  editingBudget: Budget | null,
  existingBudgets: Budget[],
): { ok: true; category: string; amount: number } | { ok: false; error: string } {
  const trimmedCategory = category.trim();
  if (!trimmedCategory) return { ok: false, error: "Selecciona una categoría." };
  const amount = Number(amountStr);
  if (!Number.isFinite(amount) || amount <= 0) {
    return { ok: false, error: "Ingresa un límite mensual mayor a 0." };
  }
  const key = normalizeCategoryKey(trimmedCategory);
  const duplicate = existingBudgets.find(
    (b) => !b.archived && b.id !== editingBudget?.id && normalizeCategoryKey(b.category) === key,
  );
  if (duplicate) {
    return { ok: false, error: `Ya existe un presupuesto activo para "${duplicate.category}".` };
  }
  return { ok: true, category: trimmedCategory, amount };
}

function BudgetThresholdPicker({
  value,
  onChange,
}: {
  value: number;
  onChange: (pct: number) => void;
}) {
  return (
    <div className="space-y-1.5">
      <Label className="text-xs font-medium">Umbral de alerta preventiva</Label>
      <div className="grid grid-cols-3 gap-2">
        {WARNING_THRESHOLD_OPTIONS.map((pct) => (
          <button
            key={pct}
            type="button"
            onClick={() => onChange(pct)}
            className={cn(
              "py-2 rounded-xl text-xs font-mono-tabular border transition",
              value === pct
                ? "bg-[#191918] text-white dark:bg-white dark:text-[#0C0C0B] border-transparent font-semibold"
                : "border-[#E4E0D8] dark:border-white/10 text-muted-foreground hover:text-foreground",
            )}
          >
            {pct}%
          </button>
        ))}
      </div>
    </div>
  );
}

function BudgetFormFields({
  category,
  onCategoryChange,
  amount,
  onAmountChange,
  warnThreshold,
  onWarnThresholdChange,
  errorMsg,
  saving,
  onCancel,
}: {
  category: string;
  onCategoryChange: (c: string) => void;
  amount: string;
  onAmountChange: (a: string) => void;
  warnThreshold: number;
  onWarnThresholdChange: (pct: number) => void;
  errorMsg: string | null;
  saving: boolean;
  onCancel: () => void;
}) {
  return (
    <>
      <div className="space-y-1.5">
        <Label className="text-xs font-medium">Categoría</Label>
        <CategorySelectWithCreate value={category} onChange={onCategoryChange} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="budget-limit-amount" className="text-xs font-medium">
          Límite mensual
        </Label>
        <Input
          id="budget-limit-amount"
          type="number"
          step="0.01"
          min="1"
          value={amount}
          onChange={(e) => onAmountChange(e.target.value)}
          placeholder="Ej. 4000"
          className="h-10 rounded-xl font-mono-tabular"
        />
      </div>
      <BudgetThresholdPicker value={warnThreshold} onChange={onWarnThresholdChange} />
      {errorMsg && (
        <p role="alert" className="text-xs text-destructive font-medium">
          {errorMsg}
        </p>
      )}
      <div className="flex justify-end gap-2 pt-2">
        <Button type="button" variant="outline" onClick={onCancel} className="rounded-xl">
          Cancelar
        </Button>
        <Button type="submit" disabled={saving} className="rounded-xl">
          {saving ? "Guardando..." : "Guardar presupuesto"}
        </Button>
      </div>
    </>
  );
}

interface BudgetDraft {
  category: string;
  amount: string;
  warnThreshold: number;
}

function resolveInitialDraft(editingBudget: Budget | null): BudgetDraft {
  if (!editingBudget) return { category: "Alimentación", amount: "", warnThreshold: 80 };
  const warn = editingBudget.alertThresholds.find((t) => t < 100) ?? 80;
  return {
    category: editingBudget.category,
    amount: String(editingBudget.amount),
    warnThreshold: WARNING_THRESHOLD_OPTIONS.includes(warn as 70 | 80 | 90) ? warn : 80,
  };
}

export function BudgetFormSheet({
  open,
  onOpenChange,
  editingBudget,
  existingBudgets,
  onSave,
}: BudgetFormSheetProps) {
  const [draft, setDraft] = useState<BudgetDraft>(() => resolveInitialDraft(editingBudget));
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setErrorMsg(null);
    setDraft(resolveInitialDraft(editingBudget));
  }, [open, editingBudget]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    const validation = validateBudgetDraft(draft.category, draft.amount, editingBudget, existingBudgets);
    if (!validation.ok) return setErrorMsg(validation.error);

    setSaving(true);
    setErrorMsg(null);
    try {
      await onSave({ category: validation.category, amount: validation.amount, alertThresholds: [draft.warnThreshold, 100] });
      onOpenChange(false);
    } catch {
      setErrorMsg("No se pudo guardar el presupuesto.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md rounded-2xl border border-[#E4E0D8] dark:border-white/10 bg-card p-6">
        <DialogHeader>
          <DialogTitle className="font-display-v2 text-xl font-normal">
            {editingBudget ? "Editar presupuesto" : "Nuevo presupuesto mensual"}
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            Solo los gastos del mes en curso cuentan contra el límite (traspasos y ahorros excluidos).
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4 pt-1">
          <BudgetFormFields
            category={draft.category}
            onCategoryChange={(category) => setDraft((prev) => ({ ...prev, category }))}
            amount={draft.amount}
            onAmountChange={(amount) => setDraft((prev) => ({ ...prev, amount }))}
            warnThreshold={draft.warnThreshold}
            onWarnThresholdChange={(warnThreshold) => setDraft((prev) => ({ ...prev, warnThreshold }))}
            errorMsg={errorMsg}
            saving={saving}
            onCancel={() => onOpenChange(false)}
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}
