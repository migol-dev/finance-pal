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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { fmt, type Account, type CreditCardStatement } from "@/lib/finance";
import { INPUT_CLASS, SELECT_TRIGGER_CLASS } from "./account-form-logic";
import { todayYMD, type PayCreditCardInput } from "./useCuentasState";

export interface PayCreditCardDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  card: Account;
  statement: CreditCardStatement;
  accounts: Account[];
  onPay: (input: PayCreditCardInput) => Promise<boolean>;
}

function payableSourceAccounts(accounts: Account[], cardId: string): Account[] {
  return accounts.filter(
    (account) =>
      account.id !== cardId &&
      (account.type === "bank" || account.type === "cash" || account.type === "other"),
  );
}

function defaultSourceId(sources: Account[], cardCurrency?: string): string {
  const sameCurrency = sources.filter((a) => !cardCurrency || !a.currency || a.currency === cardCurrency);
  const pool = sameCurrency.length > 0 ? sameCurrency : sources;
  const preferred =
    pool.find((a) => a.type === "bank" && (a.initialBalance ?? 0) > 0) ??
    pool.find((a) => a.type === "bank") ??
    pool.find((a) => a.type === "cash") ??
    pool[0];
  return preferred?.id ?? "";
}

function initialAmount(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return "0";
  return String(Math.round(value * 100) / 100);
}

function PaySourceSelect({
  sources,
  value,
  onChange,
}: {
  sources: Account[];
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor="pay-card-source" className="text-xs font-medium">
        ¿Desde qué cuenta pagas?
      </Label>
      <Select value={value || undefined} onValueChange={onChange}>
        <SelectTrigger id="pay-card-source" className={SELECT_TRIGGER_CLASS}>
          <SelectValue placeholder="Selecciona una cuenta" />
        </SelectTrigger>
        <SelectContent>
          {sources.map((account) => (
            <SelectItem key={account.id} value={account.id}>
              {account.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <p className="text-xs text-muted-foreground leading-snug">
        El dinero sale de esta cuenta y se abona a tu tarjeta.
      </p>
    </div>
  );
}

function PayAmountAndDate({
  amount,
  date,
  onAmountChange,
  onDateChange,
}: {
  amount: string;
  date: string;
  onAmountChange: (value: string) => void;
  onDateChange: (value: string) => void;
}) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
      <div className="space-y-1.5">
        <Label htmlFor="pay-card-amount" className="text-xs font-medium">
          Monto a pagar
        </Label>
        <Input
          id="pay-card-amount"
          type="number"
          min="0"
          step="0.01"
          inputMode="decimal"
          autoComplete="off"
          value={amount}
          onChange={(e) => onAmountChange(e.target.value)}
          className={`${INPUT_CLASS} font-mono-tabular`}
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="pay-card-date" className="text-xs font-medium">
          Fecha del pago
        </Label>
        <Input
          id="pay-card-date"
          type="date"
          value={date}
          onChange={(e) => onDateChange(e.target.value)}
          className={`${INPUT_CLASS} font-mono-tabular`}
        />
      </div>
    </div>
  );
}

function PayNoteAndSubmit({
  note,
  onNoteChange,
  submitting,
  disabled,
}: {
  note: string;
  onNoteChange: (value: string) => void;
  submitting: boolean;
  disabled: boolean;
}) {
  return (
    <>
      <div className="space-y-1.5">
        <Label htmlFor="pay-card-note" className="text-xs font-medium">
          Nota (opcional)
        </Label>
        <Input
          id="pay-card-note"
          autoComplete="off"
          value={note}
          onChange={(e) => onNoteChange(e.target.value)}
          placeholder="Ej. Pago antes del corte"
          className={INPUT_CLASS}
        />
      </div>
      <Button
        type="submit"
        disabled={disabled || submitting}
        className="w-full min-h-[48px] rounded-lg font-medium text-sm"
      >
        {submitting ? "Registrando pago…" : "Confirmar pago"}
      </Button>
    </>
  );
}

interface PayDialogFormProps {
  sources: Account[];
  cardCurrency?: string;
  totalUsed: number;
  dueAmount: number;
  fromAccountId: string;
  onFromChange: (value: string) => void;
  amount: string;
  date: string;
  onAmountChange: (value: string) => void;
  onDateChange: (value: string) => void;
  note: string;
  onNoteChange: (value: string) => void;
  submitting: boolean;
  onSubmit: (e: React.FormEvent) => void;
}

function PayWarnings({
  sources,
  fromAccountId,
  cardCurrency,
  amount,
  totalUsed,
}: Pick<PayDialogFormProps, "sources" | "fromAccountId" | "cardCurrency" | "amount" | "totalUsed">) {
  const source = sources.find((a) => a.id === fromAccountId);
  const parsed = Number(amount);
  const currencyMismatch =
    Boolean(source?.currency && cardCurrency && source.currency !== cardCurrency);
  const isOverpay = Number.isFinite(parsed) && parsed > totalUsed && totalUsed >= 0 && parsed > 0;
  if (!currencyMismatch && !isOverpay) return null;
  return (
    <div role="alert" className="space-y-1 rounded-lg border border-warning/30 bg-warning/10 px-3 py-2 text-xs text-warning">
      {currencyMismatch && <p>La cuenta origen ({source?.currency}) tiene distinta moneda que la tarjeta ({cardCurrency}).</p>}
      {isOverpay && <p>El monto supera la deuda total actual ({fmt(totalUsed)}) y generará saldo a favor.</p>}
    </div>
  );
}

function PayDialogForm({
  sources,
  cardCurrency,
  totalUsed,
  dueAmount,
  fromAccountId,
  onFromChange,
  amount,
  date,
  onAmountChange,
  onDateChange,
  note,
  onNoteChange,
  submitting,
  onSubmit,
}: PayDialogFormProps) {
  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      <p className="rounded-lg bg-surface-subtle px-3 py-2 text-xs text-muted-foreground">
        {dueAmount > 0 ? (
          <>
            Pago para no generar intereses:{" "}
            <span className="font-semibold font-mono-tabular text-foreground">
              {fmt(dueAmount)}
            </span>
          </>
        ) : (
          "Tu corte actual está cubierto. Puedes hacer un abono anticipado a tu saldo."
        )}
      </p>
      {sources.length === 0 ? (
        <p role="alert" className="text-xs text-destructive">
          Necesitas una cuenta de débito o efectivo para pagar tu tarjeta.
        </p>
      ) : (
        <PaySourceSelect sources={sources} value={fromAccountId} onChange={onFromChange} />
      )}
      <PayAmountAndDate
        amount={amount}
        date={date}
        onAmountChange={onAmountChange}
        onDateChange={onDateChange}
      />
      <PayWarnings
        sources={sources}
        fromAccountId={fromAccountId}
        cardCurrency={cardCurrency}
        amount={amount}
        totalUsed={totalUsed}
      />
      <PayNoteAndSubmit
        note={note}
        onNoteChange={onNoteChange}
        submitting={submitting}
        disabled={sources.length === 0}
      />
    </form>
  );
}

function PayDialogContent({
  card,
  statement,
  accounts,
  onOpenChange,
  onPay,
}: Omit<PayCreditCardDialogProps, "open">) {
  const sources = payableSourceAccounts(accounts, card.id);
  const [fromAccountId, setFromAccountId] = useState(() => defaultSourceId(sources, card.currency));
  const [amount, setAmount] = useState(() => initialAmount(statement.paymentToAvoidInterest));
  const [date, setDate] = useState(() => todayYMD());
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    const parsed = Number(amount);
    if (!fromAccountId || !Number.isFinite(parsed) || parsed <= 0) {
      toast.error("Selecciona una cuenta e ingresa un monto válido");
      return;
    }
    setSubmitting(true);
    const ok = await onPay({
      cardAccountId: card.id,
      fromAccountId,
      amount: parsed,
      date,
      note: note.trim() || undefined,
    });
    setSubmitting(false);
    if (ok) onOpenChange(false);
  };

  return (
    <DialogContent className="rounded-xl max-h-[90dvh] overflow-y-auto sm:max-w-md">
      <DialogHeader>
        <DialogTitle className="text-lg font-semibold">Pagar tarjeta de crédito</DialogTitle>
        <DialogDescription className="text-sm text-muted-foreground">
          Elige desde qué cuenta sale el dinero. Es un traspaso: no suma a tus gastos.
        </DialogDescription>
      </DialogHeader>
      <PayDialogForm
        sources={sources}
        cardCurrency={card.currency}
        totalUsed={statement.totalUsed}
        dueAmount={statement.paymentToAvoidInterest}
        fromAccountId={fromAccountId}
        onFromChange={setFromAccountId}
        amount={amount}
        date={date}
        onAmountChange={setAmount}
        onDateChange={setDate}
        note={note}
        onNoteChange={setNote}
        submitting={submitting}
        onSubmit={handleSubmit}
      />
    </DialogContent>
  );
}

export function PayCreditCardDialog({
  open,
  onOpenChange,
  card,
  statement,
  accounts,
  onPay,
}: PayCreditCardDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open && (
        <PayDialogContent
          card={card}
          statement={statement}
          accounts={accounts}
          onOpenChange={onOpenChange}
          onPay={onPay}
        />
      )}
    </Dialog>
  );
}
