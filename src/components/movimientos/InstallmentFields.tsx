import { useId, useState } from "react";
import { ChevronDown } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  fmt2,
  fromCents,
  splitInstallmentCents,
  toCents,
  type Account,
  type Transaction,
} from "@/lib/finance";
import { cn } from "@/lib/utils";

const CHIP_MONTHS = [1, 3, 6, 9, 12, 18, 24];

interface InstallmentFieldsProps {
  type: Transaction["type"];
  account?: Account;
  amount: number;
  months: number;
  alreadyPaidCount: number;
  onMonthsChange: (months: number) => void;
  onAlreadyPaidCountChange: (count: number) => void;
}

function previewMonthlyAmount(amount: number, months: number, paid: number): number {
  const totalCents = toCents(amount);
  const schedule = splitInstallmentCents(totalCents, months);
  return fromCents(schedule[paid] ?? 0);
}

function MonthChips({
  months,
  onSelect,
}: {
  months: number;
  onSelect: (months: number) => void;
}) {
  return (
    <div role="group" aria-label="Meses sin intereses" className="flex flex-wrap gap-1.5">
      {CHIP_MONTHS.map((value) => {
        const selected = months === value;
        return (
          <button
            key={value}
            type="button"
            aria-pressed={selected}
            onClick={() => onSelect(value)}
            className={cn(
              "min-h-[48px] sm:min-h-[40px] min-w-[52px] rounded-lg border px-3 text-xs font-medium font-mono-tabular transition-colors duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
              selected
                ? "border-primary bg-primary text-primary-foreground font-semibold"
                : "border-border-subtle bg-card text-muted-foreground hover:bg-muted/50 hover:text-foreground",
            )}
          >
            {value === 1 ? "1 pago" : value}
          </button>
        );
      })}
    </div>
  );
}

function AlreadyPaidDisclosure({
  months,
  alreadyPaidCount,
  onAlreadyPaidCountChange,
}: {
  months: number;
  alreadyPaidCount: number;
  onAlreadyPaidCountChange: (count: number) => void;
}) {
  const [expanded, setExpanded] = useState(alreadyPaidCount > 0);
  const buttonId = useId();
  const panelId = useId();
  const inputId = useId();

  return (
    <div className="space-y-2">
      <button
        type="button"
        aria-expanded={expanded}
        aria-controls={panelId}
        onClick={() => setExpanded((prev) => !prev)}
        className="flex min-h-[48px] sm:min-h-[40px] w-full items-center justify-between gap-2 rounded-lg border border-border-subtle bg-card px-3 text-left text-xs font-medium text-muted-foreground transition-colors duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        <span id={buttonId}>¿Ya habías empezado a pagarlo?</span>
        <ChevronDown
          className={cn(
            "size-4 shrink-0 transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none",
            expanded && "rotate-180",
          )}
          strokeWidth={1.75}
          aria-hidden="true"
        />
      </button>
      {expanded && (
        <div id={panelId} className="space-y-1">
          <Label htmlFor={inputId} className="text-xs font-medium">
            Cuotas ya pagadas (0 a {months - 1})
          </Label>
          <Input
            id={inputId}
            type="number"
            min={0}
            max={months - 1}
            step={1}
            inputMode="numeric"
            autoComplete="off"
            value={alreadyPaidCount}
            onChange={(event) =>
              onAlreadyPaidCountChange(
                event.target.value === "" ? 0 : Number(event.target.value),
              )
            }
            className="h-10 rounded-lg border-border-subtle bg-background text-xs font-mono-tabular"
          />
          <p className="text-xs leading-snug text-muted-foreground">
            Solo registraremos en tu tarjeta las cuotas que aún te faltan por pagar
          </p>
        </div>
      )}
    </div>
  );
}

export function InstallmentFields({
  type,
  account,
  amount,
  months,
  alreadyPaidCount,
  onMonthsChange,
  onAlreadyPaidCountChange,
}: InstallmentFieldsProps) {
  if (type !== "expense" || account?.type !== "credit_card") return null;

  const parsedAmount = Number.isFinite(amount) && amount > 0 ? amount : 0;
  const safeMonths = Math.max(1, Math.trunc(months) || 1);
  const paid = Math.min(
    Math.max(0, Math.trunc(alreadyPaidCount) || 0),
    Math.max(0, safeMonths - 1),
  );
  const showPreview = safeMonths > 1 && parsedAmount > 0;

  const handleSelectMonths = (next: number) => {
    onMonthsChange(next);
    if (alreadyPaidCount > next - 1) onAlreadyPaidCountChange(0);
  };

  return (
    <div className="space-y-2.5 rounded-xl border border-border-subtle bg-surface-subtle p-3">
      <p className="text-xs font-semibold text-foreground">Meses sin intereses</p>
      <MonthChips months={safeMonths} onSelect={handleSelectMonths} />
      {showPreview && (
        <p
          className="text-xs font-medium font-mono-tabular text-foreground"
          aria-live="polite"
        >
          Pagarás {fmt2(previewMonthlyAmount(parsedAmount, safeMonths, paid))} / mes durante{" "}
          {paid > 0 ? `las ${safeMonths - paid} cuotas restantes` : `${safeMonths} meses`}
        </p>
      )}
      {safeMonths > 1 && (
        <AlreadyPaidDisclosure
          months={safeMonths}
          alreadyPaidCount={alreadyPaidCount}
          onAlreadyPaidCountChange={onAlreadyPaidCountChange}
        />
      )}
    </div>
  );
}
