import { useMemo, useState } from "react";
import { CalendarClock, CreditCard, Scissors } from "lucide-react";
import { ElegantConfirm } from "@/components/app/ElegantConfirm";
import { Button } from "@/components/ui/button";
import {
  fmt,
  fmtDate,
  fromCents,
  listActiveInstallmentPlansForCard,
  type Account,
  type ActiveInstallmentPlan,
  type CreditCardStatement,
  type CreditUtilizationTone,
  type Transaction,
} from "@/lib/finance";
import { cn } from "@/lib/utils";
import { PayCreditCardDialog } from "./PayCreditCardDialog";
import { PinToHomeButton } from "@/components/widgets/PinToHomeButton";
import type { PayCreditCardInput } from "./useCuentasState";

export interface CreditCardInspectorSectionProps {
  account: Account;
  statement: CreditCardStatement;
  accounts: Account[];
  transactions: Transaction[];
  onPay: (input: PayCreditCardInput) => Promise<boolean>;
  onSettleEarly: (txId: string) => Promise<boolean>;
}

const TONE_LABEL: Record<CreditUtilizationTone, string> = {
  healthy: "Uso saludable",
  moderate: "Uso moderado",
  high: "Uso alto",
};

const TONE_BAR: Record<CreditUtilizationTone, string> = {
  healthy: "bg-primary",
  moderate: "bg-warning",
  high: "bg-destructive",
};

function dueCountdownText(statement: CreditCardStatement): string {
  if (statement.paymentToAvoidInterest <= 0) return "Corte cubierto";
  const days = statement.window.daysUntilDue;
  if (days > 1) return `Vence en ${days} días`;
  if (days === 1) return "Vence en 1 día";
  if (days === 0) return "Vence hoy";
  const overdue = Math.abs(days);
  return `Venció hace ${overdue} ${overdue === 1 ? "día" : "días"}`;
}

function CreditDueBlock({
  statement,
  hasSource,
  canPay,
  onOpenPay,
}: {
  statement: CreditCardStatement;
  hasSource: boolean;
  canPay: boolean;
  onOpenPay: () => void;
}) {
  const isAdvanceOnly =
    statement.paymentToAvoidInterest <= 0 && statement.totalUsed > 0;
  return (
    <div className="space-y-2">
      <p className="text-xs font-medium text-muted-foreground">
        Pago para no generar intereses
      </p>
      <p className="text-2xl sm:text-3xl font-semibold tracking-tight font-mono-tabular text-foreground break-words">
        {fmt(statement.paymentToAvoidInterest)}
      </p>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1 font-mono-tabular">
          <CalendarClock className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
          Límite: {fmtDate(statement.window.paymentDueDate)}
        </span>
        <span aria-hidden="true">·</span>
        <span
          className={cn(
            "font-medium",
            statement.paymentToAvoidInterest > 0 ? "text-foreground" : "text-primary",
          )}
        >
          {dueCountdownText(statement)}
        </span>
      </div>
      <Button
        type="button"
        onClick={onOpenPay}
        disabled={!canPay}
        aria-haspopup="dialog"
        className="w-full min-h-[48px] sm:min-h-[40px] rounded-lg text-sm font-medium gap-2 disabled:bg-muted disabled:text-muted-foreground disabled:opacity-100"
      >
        <CreditCard className="size-4" strokeWidth={1.75} aria-hidden="true" />
        Pagar tarjeta
      </Button>
      {!hasSource && (
        <p className="text-xs text-muted-foreground">
          Agrega una cuenta de débito o efectivo para registrar pagos.
        </p>
      )}
      {hasSource && isAdvanceOnly && (
        <p className="text-xs text-muted-foreground">
          Corte cubierto; puedes hacer un abono anticipado a tu saldo.
        </p>
      )}
    </div>
  );
}

function CreditUtilizationBlock({ statement }: { statement: CreditCardStatement }) {
  const tone = statement.utilizationTone;
  const label = TONE_LABEL[tone];
  const pct = Math.max(0, Math.min(100, statement.utilizationPct));
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="font-medium text-foreground">{label}</span>
        <span className="font-mono-tabular text-muted-foreground">
          {statement.utilizationPct.toFixed(1)}%
        </span>
      </div>
      <div
        role="progressbar"
        aria-label="Uso de la tarjeta de crédito"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(pct)}
        aria-valuetext={`${label} ${statement.utilizationPct.toFixed(1)}%`}
        className="h-2 w-full rounded-full bg-surface-subtle overflow-hidden"
      >
        <div
          className={cn(
            "h-full rounded-full transition-[width] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none",
            TONE_BAR[tone],
          )}
          style={{ width: `${pct}%` }}
        />
      </div>
      <p className="text-xs text-muted-foreground font-mono-tabular">
        Crédito disponible: {fmt(statement.availableCredit)} de {fmt(statement.creditLimit)}
      </p>
    </div>
  );
}

function MsiPlanRow({
  plan,
  onSettle,
}: {
  plan: ActiveInstallmentPlan;
  onSettle: () => void;
}) {
  const monthly = fmt(fromCents(plan.monthlyCents));
  const remaining = fmt(fromCents(plan.remainingCents));
  return (
    <li className="py-2.5 first:pt-0 last:pb-0 flex flex-wrap items-center justify-between gap-2">
      <div className="min-w-0">
        <p className="text-sm font-medium text-foreground truncate">
          {plan.transaction.concept}
        </p>
        <p className="text-xs text-muted-foreground font-mono-tabular mt-0.5">
          {plan.paidCount} de {plan.months} pagos · {monthly}/mes · Restan {remaining}
        </p>
      </div>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={onSettle}
        className="min-h-[48px] sm:min-h-[36px] rounded-lg text-xs font-medium shrink-0"
      >
        Liquidar antes
      </Button>
    </li>
  );
}

function MsiPlansBlock({
  plans,
  onRequestSettle,
}: {
  plans: ActiveInstallmentPlan[];
  onRequestSettle: (plan: ActiveInstallmentPlan) => void;
}) {
  return (
    <div className="space-y-2">
      <h3 className="text-xs font-semibold text-foreground">Compras a MSI activas</h3>
      {plans.length === 0 ? (
        <p className="text-xs text-muted-foreground">
          No tienes compras a meses sin intereses activas.
        </p>
      ) : (
        <ul className="divide-y divide-border-subtle">
          {plans.map((plan) => (
            <MsiPlanRow
              key={plan.transaction.id}
              plan={plan}
              onSettle={() => onRequestSettle(plan)}
            />
          ))}
        </ul>
      )}
    </div>
  );
}

function SettleConfirmDialog({
  plan,
  onCancel,
  onConfirm,
}: {
  plan: ActiveInstallmentPlan | null;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <ElegantConfirm
      open={Boolean(plan)}
      onOpenChange={(open) => {
        if (!open) onCancel();
      }}
      title="¿Liquidar esta compra antes de tiempo?"
      description={
        <span className="text-sm text-muted-foreground">
          Liquidarás{" "}
          <span className="font-semibold text-foreground">
            {plan?.transaction.concept}
          </span>{" "}
          por{" "}
          <span className="font-semibold font-mono-tabular text-foreground">
            {plan ? fmt(fromCents(plan.remainingCents)) : fmt(0)}
          </span>
          . El saldo restante se reflejará en el gasto y presupuesto de este mes.
          El pago a la tarjeta se registra aparte con “Pagar tarjeta”.
        </span>
      }
      onConfirm={onConfirm}
      icon={Scissors}
      confirmText="Sí, liquidar"
    />
  );
}

export function CreditCardInspectorSection({
  account,
  statement,
  accounts,
  transactions,
  onPay,
  onSettleEarly,
}: CreditCardInspectorSectionProps) {
  const [payOpen, setPayOpen] = useState(false);
  const [pendingSettle, setPendingSettle] = useState<ActiveInstallmentPlan | null>(null);
  const plans = useMemo(
    () => listActiveInstallmentPlansForCard(account, transactions, new Date(Date.now())),
    [account, transactions],
  );
  const hasSource = accounts.some(
    (item) =>
      item.id !== account.id &&
      (item.type === "bank" || item.type === "cash" || item.type === "other"),
  );
  const canPay =
    (statement.paymentToAvoidInterest > 0 || statement.totalUsed > 0) && hasSource;

  const handleConfirmSettle = async () => {
    if (pendingSettle) await onSettleEarly(pendingSettle.transaction.id);
    setPendingSettle(null);
  };

  return (
    <div className="py-4 border-t border-border-subtle space-y-4">
      <CreditDueBlock
        statement={statement}
        hasSource={hasSource}
        canPay={canPay}
        onOpenPay={() => setPayOpen(true)}
      />
      <CreditUtilizationBlock statement={statement} />
      <PinToHomeButton
        family="credit_radar"
        presetConfig={{ targetAccountIds: [account.id] }}
        label="Fijar tarjeta en pantalla principal"
        className="w-full justify-center"
      />
      <MsiPlansBlock plans={plans} onRequestSettle={setPendingSettle} />
      <PayCreditCardDialog
        open={payOpen}
        onOpenChange={setPayOpen}
        card={account}
        statement={statement}
        accounts={accounts}
        onPay={onPay}
      />
      <SettleConfirmDialog
        plan={pendingSettle}
        onCancel={() => setPendingSettle(null)}
        onConfirm={handleConfirmSettle}
      />
    </div>
  );
}
