import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { CategorySelectWithCreate } from "@/components/app/CategorySelectWithCreate";
import { AppIcon } from "@/components/icons/AppIcon";
import {
  FREQ_LABEL,
  PAYMENT_METHOD_ICON,
  PAYMENT_METHOD_LABEL,
  TYPE_LABEL,
  type Account,
  type Frequency,
  type IconRef,
  type ItemType,
  type PaymentMethod,
  type Priority,
} from "@/lib/finance";

export interface FijoDraft {
  type: ItemType;
  category: string;
  concept: string;
  amount: string;
  frequency: Frequency;
  priority: Priority;
  payDay: string;
  payWeekDay: string;
  note: string;
  icon: IconRef | undefined;
  startDate: string;
  endDate: string;
  paymentMethod: PaymentMethod;
  accountId: string;
}

export interface FijoFieldProps {
  draft: FijoDraft;
  patch: (value: Partial<FijoDraft>) => void;
}

const FIELD_CLASS = "min-h-[48px] sm:min-h-[40px] rounded-lg text-sm";
const ITEM_TYPES: ItemType[] = [
  "income_fixed",
  "expense_fixed",
  "expense_variable",
  "saving_fixed",
];
const FREQUENCIES: Frequency[] = [
  "weekly",
  "biweekly",
  "monthly",
  "bimonthly",
  "quarterly",
  "fourmonthly",
  "biannual",
  "yearly",
  "one_time",
];
const WEEK_DAYS = [
  { value: "1", label: "Lunes" },
  { value: "2", label: "Martes" },
  { value: "3", label: "Miércoles" },
  { value: "4", label: "Jueves" },
  { value: "5", label: "Viernes" },
  { value: "6", label: "Sábado" },
  { value: "0", label: "Domingo" },
];
const PAYMENT_METHODS: PaymentMethod[] = ["transfer", "cash", "card", "other"];

export function FijoConceptFields({ draft, patch }: FijoFieldProps) {
  return (
    <>
      <div className="space-y-1.5">
        <Label htmlFor="fijo-type" className="text-xs font-medium">
          Tipo de concepto
        </Label>
        <Select value={draft.type} onValueChange={(v) => patch({ type: v as ItemType })}>
          <SelectTrigger id="fijo-type" className={FIELD_CLASS}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {ITEM_TYPES.map((type) => (
              <SelectItem key={type} value={type}>
                {TYPE_LABEL[type]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="fijo-concept" className="text-xs font-medium">
          Concepto
        </Label>
        <Input
          id="fijo-concept"
          autoComplete="off"
          value={draft.concept}
          onChange={(e) => patch({ concept: e.target.value })}
          placeholder="Ej. Netflix o Renta"
          className={FIELD_CLASS}
        />
      </div>
    </>
  );
}

export function FijoCategoryAmountFields({ draft, patch }: FijoFieldProps) {
  return (
    <>
      <div className="space-y-1.5">
        <p className="text-xs font-medium text-foreground">Categoría</p>
        <CategorySelectWithCreate
          value={draft.category}
          onChange={(category) => patch({ category })}
          triggerClassName={FIELD_CLASS}
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="fijo-amount" className="text-xs font-medium">
          Monto
        </Label>
        <Input
          id="fijo-amount"
          type="number"
          step="any"
          inputMode="decimal"
          value={draft.amount}
          onChange={(e) => patch({ amount: e.target.value })}
          placeholder="0.00"
          className={`${FIELD_CLASS} text-lg font-semibold font-mono-tabular`}
        />
      </div>
    </>
  );
}

export function FijoFrequencyFields({ draft, patch }: FijoFieldProps) {
  return (
    <div className="grid grid-cols-2 gap-3">
      <div className="space-y-1.5">
        <Label htmlFor="fijo-frequency" className="text-xs font-medium">
          Frecuencia
        </Label>
        <Select
          value={draft.frequency}
          onValueChange={(v) => patch({ frequency: v as Frequency })}
        >
          <SelectTrigger id="fijo-frequency" className={FIELD_CLASS}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {FREQUENCIES.map((freq) => (
              <SelectItem key={freq} value={freq}>
                {FREQ_LABEL[freq] ?? freq}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="fijo-priority" className="text-xs font-medium">
          Prioridad
        </Label>
        <Select value={draft.priority} onValueChange={(v) => patch({ priority: v as Priority })}>
          <SelectTrigger id="fijo-priority" className={FIELD_CLASS}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="high">Alta</SelectItem>
            <SelectItem value="medium">Media</SelectItem>
            <SelectItem value="low">Baja</SelectItem>
          </SelectContent>
        </Select>
      </div>
    </div>
  );
}

export function FijoDayFields({ draft, patch }: FijoFieldProps) {
  return (
    <div className="grid grid-cols-2 gap-3">
      <div className="space-y-1.5">
        <Label htmlFor="fijo-payday" className="text-xs font-medium">
          Día del mes (1–31)
        </Label>
        <Input
          id="fijo-payday"
          type="number"
          min="1"
          max="31"
          inputMode="numeric"
          value={draft.payDay}
          onChange={(e) => patch({ payDay: e.target.value })}
          placeholder="Ej. 15"
          className={`${FIELD_CLASS} font-mono-tabular`}
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="fijo-weekday" className="text-xs font-medium">
          Día de la semana
        </Label>
        <Select value={draft.payWeekDay} onValueChange={(v) => patch({ payWeekDay: v })}>
          <SelectTrigger id="fijo-weekday" className={FIELD_CLASS}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="none">No aplica</SelectItem>
            {WEEK_DAYS.map((day) => (
              <SelectItem key={day.value} value={day.value}>
                {day.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </div>
  );
}

export function FijoDateFields({ draft, patch }: FijoFieldProps) {
  return (
    <div className="grid grid-cols-2 gap-3">
      <div className="space-y-1.5">
        <Label htmlFor="fijo-start" className="text-xs font-medium">
          Fecha de inicio
        </Label>
        <Input
          id="fijo-start"
          type="date"
          value={draft.startDate}
          onChange={(e) => patch({ startDate: e.target.value })}
          className={`${FIELD_CLASS} font-mono-tabular`}
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="fijo-end" className="text-xs font-medium">
          Fecha de fin
        </Label>
        <Input
          id="fijo-end"
          type="date"
          value={draft.endDate}
          onChange={(e) => patch({ endDate: e.target.value })}
          className={`${FIELD_CLASS} font-mono-tabular`}
        />
      </div>
    </div>
  );
}

export function FijoPaymentSection({
  draft,
  patch,
  accounts,
}: FijoFieldProps & { accounts: Account[] }) {
  return (
    <div className="grid grid-cols-2 gap-3">
      <div className="space-y-1.5">
        <Label htmlFor="fijo-payment" className="text-xs font-medium">
          Método de pago habitual
        </Label>
        <Select
          value={draft.paymentMethod}
          onValueChange={(v) => patch({ paymentMethod: v as PaymentMethod })}
        >
          <SelectTrigger id="fijo-payment" className={FIELD_CLASS}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {PAYMENT_METHODS.map((method) => (
              <SelectItem key={method} value={method}>
                <span className="inline-flex items-center gap-2">
                  <AppIcon name={PAYMENT_METHOD_ICON[method]} className="size-3.5" />
                  <span>{PAYMENT_METHOD_LABEL[method]}</span>
                </span>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="fijo-account" className="text-xs font-medium">
          Cuenta asociada
        </Label>
        <Select value={draft.accountId} onValueChange={(v) => patch({ accountId: v })}>
          <SelectTrigger id="fijo-account" className={FIELD_CLASS}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="none">Automática</SelectItem>
            {accounts.map((acc) => (
              <SelectItem key={acc.id} value={acc.id}>
                {acc.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </div>
  );
}

export function FijoNoteField({ draft, patch }: FijoFieldProps) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor="fijo-note" className="text-xs font-medium">
        Nota adicional
      </Label>
      <Input
        id="fijo-note"
        autoComplete="off"
        value={draft.note}
        onChange={(e) => patch({ note: e.target.value })}
        placeholder="Opcional"
        className={FIELD_CLASS}
      />
    </div>
  );
}
