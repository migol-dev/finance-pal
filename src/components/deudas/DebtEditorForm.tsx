import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Account, Debt, IconRef, isIOweDebt } from "@/lib/finance";
import { IconPicker } from "@/components/app/IconPicker";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ArrowDownLeft, ArrowUpRight } from "lucide-react";
import { localDateNow } from "./debt-helpers";

interface DebtEditorFormProps {
  initial: Debt | null;
  accounts: Account[];
  onSave: (payload: Omit<Debt, "id" | "payments">) => Promise<void>;
}

export function DebtEditorForm({ initial, accounts, onSave }: DebtEditorFormProps) {
  const [direction, setDirection] = useState<"me_deben" | "yo_debo">(
    initial ? (isIOweDebt(initial) ? "yo_debo" : "me_deben") : "me_deben"
  );
  const [person, setPerson] = useState(initial?.person ?? "");
  const [concept, setConcept] = useState(initial?.concept ?? "");
  const [amount, setAmount] = useState(initial?.amount ? String(initial.amount) : "");
  const [date, setDate] = useState(initial?.date?.slice(0, 10) ?? localDateNow());
  const [dueDate, setDueDate] = useState(initial?.dueDate?.slice(0, 10) ?? "");
  const [accountId, setAccountId] = useState<string | undefined>(initial?.accountId);
  const [note, setNote] = useState(
    initial?.note ? initial.note.replace(/\[yo_debo\]/g, "").trim() : ""
  );
  const [icon, setIcon] = useState<IconRef | undefined>(initial?.icon);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const parsedAmount = parseFloat(amount);
    if (!person.trim() || !parsedAmount || parsedAmount <= 0) {
      toast.error("Por favor completa el nombre de la persona y un monto válido");
      return;
    }

    setIsSubmitting(true);
    try {
      const cleanNote = note.trim();
      const finalNote =
        direction === "yo_debo" ? (cleanNote ? `${cleanNote} [yo_debo]` : "[yo_debo]") : cleanNote;

      await onSave({
        person: person.trim(),
        concept: concept.trim() || (direction === "yo_debo" ? "Deuda adquirida" : "Préstamo"),
        amount: parsedAmount,
        date: new Date(`${date}T12:00:00`).toISOString(),
        dueDate: dueDate ? new Date(`${dueDate}T12:00:00`).toISOString() : undefined,
        note: finalNote || undefined,
        accountId: accountId || undefined,
        icon,
        type: direction,
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4 pt-1">
      <div>
        <Label className="text-xs mb-1.5 block">¿Quién debe el dinero?</Label>
        <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-muted/40 border border-[#E4E0D8] dark:border-white/10">
          <button
            type="button"
            onClick={() => setDirection("me_deben")}
            className={`py-2 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition ${
              direction === "me_deben"
                ? "bg-card text-emerald-700 dark:text-emerald-400 shadow-xs border border-emerald-500/20"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <ArrowDownLeft className="size-3.5" />
            <span>Me deben dinero</span>
          </button>
          <button
            type="button"
            onClick={() => setDirection("yo_debo")}
            className={`py-2 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition ${
              direction === "yo_debo"
                ? "bg-card text-rose-700 dark:text-rose-400 shadow-xs border border-rose-500/20"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <ArrowUpRight className="size-3.5" />
            <span>Yo debo dinero</span>
          </button>
        </div>
      </div>

      <div className="flex justify-center">
        <IconPicker value={icon} onChange={setIcon} />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <Label className="text-xs">Persona o Entidad</Label>
          <Input
            autoFocus
            value={person}
            onChange={(e) => setPerson(e.target.value)}
            placeholder="Ej. Juan Pérez o Banco"
            className="h-10 rounded-xl text-xs sm:text-sm"
          />
        </div>
        <div>
          <Label className="text-xs">Concepto</Label>
          <Input
            value={concept}
            onChange={(e) => setConcept(e.target.value)}
            placeholder="Ej. Préstamo vacaciones"
            className="h-10 rounded-xl text-xs sm:text-sm"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <Label className="text-xs">Monto Total</Label>
          <Input
            type="number"
            step="any"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="0.00"
            className="h-10 rounded-xl font-mono-tabular font-bold text-sm sm:text-base"
          />
        </div>
        <div>
          <Label className="text-xs">Cuenta asociada (opcional)</Label>
          <Select value={accountId} onValueChange={setAccountId}>
            <SelectTrigger className="h-10 rounded-xl text-xs sm:text-sm">
              <SelectValue placeholder="Seleccionar cuenta" />
            </SelectTrigger>
            <SelectContent>
              {accounts.map((a) => (
                <SelectItem key={a.id} value={a.id} className="text-xs">
                  {a.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <Label className="text-xs">Fecha del préstamo/deuda</Label>
          <Input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="h-10 rounded-xl text-xs"
          />
        </div>
        <div>
          <Label className="text-xs">Fecha de vencimiento (opcional)</Label>
          <Input
            type="date"
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
            className="h-10 rounded-xl text-xs"
          />
        </div>
      </div>

      <div>
        <Label className="text-xs">Nota adicional</Label>
        <Input
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Notas o condiciones del acuerdo..."
          className="h-10 rounded-xl text-xs"
        />
      </div>

      <Button
        type="submit"
        disabled={isSubmitting}
        className="w-full h-11 rounded-xl gradient-primary text-primary-foreground font-semibold text-sm border-0 shadow-glow"
      >
        {isSubmitting ? "Guardando..." : initial ? "Actualizar deuda" : "Registrar deuda"}
      </Button>
    </form>
  );
}
