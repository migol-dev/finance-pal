import { useState } from "react";
import { Clock, TrendingUp, Zap } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { fmt2, type Account, type InvestmentProjection } from "@/lib/finance";
import { INPUT_CLASS } from "./account-form-logic";
import { todayYMD, type CreditYieldInput } from "./useCuentasState";

export interface InvestmentInspectorSectionProps {
  account: Account;
  projection: InvestmentProjection;
  onCreditYield: (input: CreditYieldInput) => Promise<boolean>;
}

function availabilityLabel(projection: InvestmentProjection): string {
  if (projection.daysUntilMaturity === null) return "Disponible 24/7";
  if (projection.daysUntilMaturity > 1) {
    return `Vence en ${projection.daysUntilMaturity} días`;
  }
  if (projection.daysUntilMaturity === 1) return "Vence en 1 día";
  if (projection.daysUntilMaturity === 0) return "Vence hoy";
  return "Vencida";
}

function YieldGainStrip({ projection }: { projection: InvestmentProjection }) {
  return (
    <div className="space-y-1.5">
      <p className="text-xs font-medium text-muted-foreground">Ganancia estimada</p>
      <p className="flex flex-wrap items-center gap-x-1 gap-y-1 text-sm font-semibold font-mono-tabular text-foreground">
        <span>+{fmt2(projection.dailyYield)} / día</span>
        <span aria-hidden="true" className="text-muted-foreground">
          {" · "}
        </span>
        <span>+{fmt2(projection.monthlyYield)} / mes</span>
        <span aria-hidden="true" className="text-muted-foreground">
          {" · "}
        </span>
        <span>+{fmt2(projection.annualYield)} / año</span>
      </p>
      <p className="text-xs text-muted-foreground font-mono-tabular">
        Tasa anual {projection.annualRatePct}% · Tasa efectiva{" "}
        {projection.effectiveAnnualRatePct.toFixed(2)}%
      </p>
    </div>
  );
}

function AvailabilityBadge({ projection }: { projection: InvestmentProjection }) {
  const isInstant = projection.daysUntilMaturity === null;
  return (
    <span className="inline-flex items-center gap-1.5 rounded-lg border border-border-subtle bg-surface-subtle px-2.5 py-1 text-xs font-medium text-foreground">
      {isInstant ? (
        <Zap className="size-3.5 text-primary" strokeWidth={1.75} aria-hidden="true" />
      ) : (
        <Clock className="size-3.5 text-primary" strokeWidth={1.75} aria-hidden="true" />
      )}
      {availabilityLabel(projection)}
    </span>
  );
}

function YieldCreditForm({
  id,
  suggested,
  amount,
  onAmountChange,
  onSubmit,
  submitting,
}: {
  id: string;
  suggested: number;
  amount: string;
  onAmountChange: (value: string) => void;
  onSubmit: (e: React.FormEvent) => void;
  submitting: boolean;
}) {
  return (
    <form
      id={id}
      onSubmit={onSubmit}
      className="space-y-2 rounded-lg border border-border-subtle p-3"
      noValidate
    >
      <p className="text-xs text-muted-foreground">
        Rendimiento sugerido desde tu último abono:{" "}
        <span className="font-mono-tabular text-foreground">{fmt2(suggested)}</span>
      </p>
      <div className="space-y-1">
        <Label htmlFor={`${id}-amount`} className="text-xs font-medium">
          Monto del rendimiento
        </Label>
        <Input
          id={`${id}-amount`}
          type="number"
          min="0.01"
          step="0.01"
          inputMode="decimal"
          autoComplete="off"
          value={amount}
          onChange={(e) => onAmountChange(e.target.value)}
          className={`${INPUT_CLASS} font-mono-tabular`}
        />
        <p className="text-xs text-muted-foreground">
          Puedes ajustarlo al centavo antes de confirmar.
        </p>
      </div>
      <Button
        type="submit"
        disabled={submitting}
        className="w-full min-h-[48px] sm:min-h-[40px] rounded-lg text-sm font-medium"
      >
        {submitting ? "Abonando..." : "Confirmar abono"}
      </Button>
    </form>
  );
}

export function InvestmentInspectorSection({
  account,
  projection,
  onCreditYield,
}: InvestmentInspectorSectionProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [amount, setAmount] = useState(() => projection.suggestedYieldToCredit.toFixed(2));
  const [submitting, setSubmitting] = useState(false);
  const formId = `yield-form-${account.id}`;

  const handleToggle = () => {
    setAmount(projection.suggestedYieldToCredit.toFixed(2));
    setIsOpen((prev) => !prev);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    const parsed = Number(amount);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      toast.error("Ingresa un monto válido");
      return;
    }
    setSubmitting(true);
    const ok = await onCreditYield({
      accountId: account.id,
      amount: parsed,
      date: todayYMD(),
    });
    setSubmitting(false);
    if (ok) setIsOpen(false);
  };

  return (
    <div className="py-4 border-t border-border-subtle space-y-4">
      <YieldGainStrip projection={projection} />
      <AvailabilityBadge projection={projection} />
      <div className="space-y-2">
        <Button
          type="button"
          variant="outline"
          onClick={handleToggle}
          aria-expanded={isOpen}
          aria-controls={formId}
          className="w-full min-h-[48px] sm:min-h-[40px] rounded-lg text-sm font-medium gap-2"
        >
          <TrendingUp className="size-4" strokeWidth={1.75} aria-hidden="true" />
          Abonar rendimiento sugerido
        </Button>
        {isOpen && (
          <YieldCreditForm
            id={formId}
            suggested={projection.suggestedYieldToCredit}
            amount={amount}
            onAmountChange={setAmount}
            onSubmit={handleSubmit}
            submitting={submitting}
          />
        )}
      </div>
    </div>
  );
}
