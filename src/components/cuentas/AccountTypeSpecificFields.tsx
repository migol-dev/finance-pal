import type { ReactNode } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { InvestmentCompounding, InvestmentLiquidity } from "@/lib/finance";
import { cn } from "@/lib/utils";
import {
  INPUT_CLASS,
  SELECT_TRIGGER_CLASS,
  type AccountDraft,
} from "./account-form-logic";

interface DraftFieldProps {
  draft: AccountDraft;
  patch: (value: Partial<AccountDraft>) => void;
}

interface InputFieldProps {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  help: string;
  placeholder?: string;
  type?: "text" | "number" | "date";
  step?: string;
  min?: string;
  max?: string;
  maxLength?: number;
  inputMode?: "numeric" | "decimal";
}

function InputField({
  id,
  label,
  value,
  onChange,
  help,
  placeholder,
  type = "text",
  step,
  min,
  max,
  maxLength,
  inputMode,
}: InputFieldProps) {
  const mono = type !== "text" || Boolean(inputMode);
  return (
    <div className="space-y-1">
      <Label htmlFor={id} className="text-xs font-medium">
        {label}
      </Label>
      <Input
        id={id}
        type={type}
        step={step}
        min={min}
        max={max}
        maxLength={maxLength}
        inputMode={inputMode}
        autoComplete="off"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className={cn(INPUT_CLASS, mono && "font-mono-tabular")}
      />
      <p className="text-xs text-muted-foreground leading-snug">{help}</p>
    </div>
  );
}

function SelectField({
  id,
  label,
  value,
  onChange,
  help,
  options,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  help: ReactNode;
  options: Array<{ value: string; label: string }>;
}) {
  return (
    <div className="space-y-1">
      <Label htmlFor={id} className="text-xs font-medium">
        {label}
      </Label>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger id={id} className={SELECT_TRIGGER_CLASS}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <p className="text-xs text-muted-foreground leading-snug">{help}</p>
    </div>
  );
}

function CreditLimitFields({ draft, patch }: DraftFieldProps) {
  return (
    <div className="grid grid-cols-2 gap-3">
      <InputField
        id="account-credit-limit"
        label="Límite de crédito"
        value={draft.creditLimit}
        onChange={(creditLimit) => patch({ creditLimit })}
        type="number"
        min="0"
        step="0.01"
        inputMode="decimal"
        placeholder="Ej. 30000"
        help="El monto máximo que tu banco te autorizó."
      />
      <InputField
        id="account-last4"
        label="Últimos 4 dígitos (opcional)"
        value={draft.last4}
        onChange={(raw) => {
          const digits = raw.replace(/\D/g, "");
          patch({ last4: digits.length >= 13 ? digits.slice(-4) : digits });
        }}
        inputMode="numeric"
        placeholder="Ej. 4821"
        help="Solo los últimos 4 números. Nunca el número completo."
      />
    </div>
  );
}

function CreditCycleFields({ draft, patch }: DraftFieldProps) {
  return (
    <div className="grid grid-cols-2 gap-3">
      <InputField
        id="account-cut-day"
        label="Día de corte (1–31)"
        value={draft.cutDay}
        onChange={(cutDay) => patch({ cutDay })}
        type="number"
        min="1"
        max="31"
        step="1"
        inputMode="numeric"
        placeholder="Ej. 20"
        help="El día del mes en que tu banco cierra el periodo."
      />
      <InputField
        id="account-due-day"
        label="Día límite de pago (1–31)"
        value={draft.dueDay}
        onChange={(dueDay) => patch({ dueDay })}
        type="number"
        min="1"
        max="31"
        step="1"
        inputMode="numeric"
        placeholder="Ej. 10"
        help="El día en que debes pagar para no generar intereses."
      />
    </div>
  );
}

function PreviousDebtField({ draft, patch }: DraftFieldProps) {
  return (
    <InputField
      id="account-previous-debt"
      label="Deuda actual previa (opcional)"
      value={draft.previousDebt}
      onChange={(previousDebt) => patch({ previousDebt })}
      type="number"
      min="0"
      step="0.01"
      inputMode="decimal"
      placeholder="Ej. 5000"
      help="Si ya tienes saldo pendiente hoy, escríbelo aquí. Se guarda como deuda inicial."
    />
  );
}

function CreditCardFields({ draft, patch }: DraftFieldProps) {
  return (
    <div className="space-y-3 rounded-lg border border-border-subtle p-3">
      <p className="text-xs font-semibold text-foreground">Datos de tu tarjeta de crédito</p>
      <CreditLimitFields draft={draft} patch={patch} />
      <CreditCycleFields draft={draft} patch={patch} />
      <PreviousDebtField draft={draft} patch={patch} />
    </div>
  );
}

const LIQUIDITY_OPTIONS = [
  { value: "instant", label: "A la vista (24/7)" },
  { value: "term", label: "Plazo fijo" },
];

const COMPOUNDING_OPTIONS = [
  { value: "daily", label: "Diaria (ej. Cajita Nu)" },
  { value: "monthly", label: "Mensual" },
  { value: "at_maturity", label: "Al vencimiento (ej. CETES)" },
];

function InvestmentSelects({ draft, patch }: DraftFieldProps) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
      <SelectField
        id="account-liquidity"
        label="Disponibilidad"
        value={draft.liquidity}
        onChange={(liquidity) => patch({ liquidity: liquidity as InvestmentLiquidity })}
        options={LIQUIDITY_OPTIONS}
        help="Elige si puedes sacar tu dinero cuando quieras o en una fecha fija."
      />
      <SelectField
        id="account-compounding"
        label="Capitalización"
        value={draft.compounding}
        onChange={(compounding) =>
          patch({ compounding: compounding as InvestmentCompounding })
        }
        options={COMPOUNDING_OPTIONS}
        help="Cada cuánto se suman las ganancias a tu saldo."
      />
    </div>
  );
}

function InvestmentFields({ draft, patch }: DraftFieldProps) {
  return (
    <div className="space-y-3 rounded-lg border border-border-subtle p-3">
      <p className="text-xs font-semibold text-foreground">Datos de tu inversión</p>
      <InputField
        id="account-annual-rate"
        label="Tasa anual (%)"
        value={draft.annualRatePct}
        onChange={(annualRatePct) => patch({ annualRatePct })}
        type="number"
        min="0"
        max="100"
        step="0.01"
        inputMode="decimal"
        placeholder="Ej. 12.5"
        help="La tasa que te paga tu inversión cada año, por ejemplo 12.5."
      />
      <InvestmentSelects draft={draft} patch={patch} />
      {draft.liquidity === "term" && (
        <InputField
          id="account-maturity-date"
          label="Fecha de vencimiento"
          value={draft.maturityDate}
          onChange={(maturityDate) => patch({ maturityDate })}
          type="date"
          help="El día en que tu dinero estará disponible otra vez."
        />
      )}
    </div>
  );
}

export function AccountTypeSpecificFields({ draft, patch }: DraftFieldProps) {
  if (draft.type === "credit_card") return <CreditCardFields draft={draft} patch={patch} />;
  if (draft.type === "investment") return <InvestmentFields draft={draft} patch={patch} />;
  return null;
}
