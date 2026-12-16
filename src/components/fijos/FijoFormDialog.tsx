import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { IconPicker } from "@/components/app/IconPicker";
import {
  parseDateLocal,
  type Account,
  type FixedItem,
} from "@/lib/finance";
import {
  FijoCategoryAmountFields,
  FijoConceptFields,
  FijoDateFields,
  FijoDayFields,
  FijoFrequencyFields,
  FijoNoteField,
  FijoPaymentSection,
  type FijoDraft,
} from "./FijoFormFields";

interface FijoFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initial: FixedItem | null;
  accounts: Account[];
  onSave: (data: Omit<FixedItem, "id">) => Promise<void> | void;
}

function toLocalInputDate(raw: string | undefined, fallback: string): string {
  if (!raw) return fallback;
  const dt = parseDateLocal(raw);
  if (isNaN(dt.getTime())) return fallback;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`;
}

function monthBounds() {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return {
    firstDay: `${now.getFullYear()}-${pad(now.getMonth() + 1)}-01`,
    fiveYearsOut: `${now.getFullYear() + 5}-12-31`,
  };
}

function toIsoOrFallback(local: string, fallback: string): string {
  const datePart = /^\d{4}-\d{2}-\d{2}$/.test(local) ? local : fallback;
  const parsed = new Date(`${datePart}T12:00:00`);
  if (isNaN(parsed.getTime())) {
    return new Date(`${fallback}T12:00:00`).toISOString();
  }
  return parsed.toISOString();
}

function makeInitialDraft(initial: FixedItem | null): FijoDraft {
  const { firstDay, fiveYearsOut } = monthBounds();
  if (!initial) {
    return {
      type: "expense_fixed",
      category: "Otros",
      concept: "",
      amount: "",
      frequency: "monthly",
      priority: "medium",
      payDay: String(new Date().getDate()),
      payWeekDay: String(new Date().getDay()),
      note: "",
      icon: undefined,
      startDate: firstDay,
      endDate: fiveYearsOut,
      paymentMethod: "transfer",
      accountId: "none",
    };
  }
  return {
    type: initial.type,
    category: initial.category,
    concept: initial.concept,
    amount: String(initial.amount),
    frequency:
      (initial.frequency as string) === "annual" ? "yearly" : initial.frequency,
    priority: initial.priority,
    payDay: String(initial.payDay ?? new Date().getDate()),
    payWeekDay: String(initial.payWeekDay ?? 0),
    note: initial.note ?? "",
    icon: initial.icon,
    startDate: toLocalInputDate(initial.startDate, firstDay),
    endDate: toLocalInputDate(initial.endDate, fiveYearsOut),
    paymentMethod: initial.paymentMethod ?? "transfer",
    accountId: initial.accountId ?? "none",
  };
}

function parseDraftAmount(draft: FijoDraft): number | null {
  const amount = parseFloat(draft.amount);
  if (!Number.isFinite(amount) || amount <= 0) return null;
  if (!draft.concept.trim()) return null;
  return amount;
}

function resolveSchedule(
  draft: FijoDraft,
  fallbackDay: number,
  fallbackWeekDay: number,
) {
  const rawDay = parseInt(draft.payDay, 10);
  const payDay = Number.isFinite(rawDay) ? Math.min(31, Math.max(1, rawDay)) : fallbackDay;
  const rawWeek = parseInt(draft.payWeekDay, 10);
  const weekDay =
    Number.isFinite(rawWeek) && rawWeek >= 0 && rawWeek <= 6 ? rawWeek : fallbackWeekDay;
  const isWeekly = draft.frequency === "weekly";
  return {
    payDay: isWeekly ? undefined : payDay,
    payWeekDay: isWeekly ? weekDay : undefined,
  };
}

function buildFixedPayload(
  draft: FijoDraft,
  amount: number,
  active: boolean,
): Omit<FixedItem, "id"> {
  const bounds = monthBounds();
  const now = new Date();
  const schedule = resolveSchedule(draft, now.getDate(), now.getDay());
  return {
    type: draft.type,
    category: draft.category,
    concept: draft.concept.trim(),
    amount,
    frequency: draft.frequency,
    active,
    startDate: toIsoOrFallback(draft.startDate, bounds.firstDay),
    endDate: toIsoOrFallback(draft.endDate, bounds.fiveYearsOut),
    priority: draft.priority,
    payDay: schedule.payDay,
    payWeekDay: schedule.payWeekDay,
    note: draft.note.trim() || undefined,
    icon: draft.icon,
    paymentMethod: draft.paymentMethod,
    accountId: draft.accountId !== "none" ? draft.accountId : undefined,
  };
}

function useFijoDraft(initial: FixedItem | null) {
  const [draft, setDraft] = useState<FijoDraft>(() => makeInitialDraft(initial));
  const patch = (value: Partial<FijoDraft>) => setDraft((prev) => ({ ...prev, ...value }));
  return { draft, patch };
}

function FijoFormBody({
  initial,
  accounts,
  onSave,
}: {
  initial: FixedItem | null;
  accounts: Account[];
  onSave: (data: Omit<FixedItem, "id">) => Promise<void> | void;
}) {
  const { draft, patch } = useFijoDraft(initial);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    const amount = parseDraftAmount(draft);
    if (amount === null) {
      toast.error("Completa concepto y monto");
      return;
    }
    await onSave(buildFixedPayload(draft, amount, initial?.active ?? true));
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4" noValidate>
      <div className="flex justify-center">
        <IconPicker value={draft.icon} onChange={(icon) => patch({ icon })} />
      </div>
      <FijoConceptFields draft={draft} patch={patch} />
      <FijoCategoryAmountFields draft={draft} patch={patch} />
      <FijoFrequencyFields draft={draft} patch={patch} />
      <FijoDayFields draft={draft} patch={patch} />
      <FijoDateFields draft={draft} patch={patch} />
      <FijoPaymentSection draft={draft} patch={patch} accounts={accounts} />
      <FijoNoteField draft={draft} patch={patch} />
      <Button type="submit" className="w-full min-h-[48px] rounded-lg text-sm font-medium">
        {initial ? "Guardar cambios" : "Crear concepto fijo"}
      </Button>
    </form>
  );
}

export function FijoFormDialog({
  open,
  onOpenChange,
  initial,
  accounts,
  onSave,
}: FijoFormDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="rounded-xl max-h-[90dvh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-lg font-semibold">
            {initial ? "Editar concepto fijo" : "Nuevo concepto fijo"}
          </DialogTitle>
          <DialogDescription className="sr-only">
            Formulario para crear o editar un concepto recurrente.
          </DialogDescription>
        </DialogHeader>
        <FijoFormBody
          key={initial ? `edit-${initial.id}` : "new"}
          initial={initial}
          accounts={accounts}
          onSave={onSave}
        />
      </DialogContent>
    </Dialog>
  );
}
