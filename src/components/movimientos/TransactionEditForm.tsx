import React, { useMemo, useState } from "react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import {
  Account,
  IconRef,
  PAYMENT_METHOD_ICON,
  PAYMENT_METHOD_LABEL,
  PaymentMethod,
  Transaction,
} from "@/lib/finance";
import { getEligibleAccountsForMethod, resolveAccountForMethod } from "@/lib/payment-method-rules";
import { prepareReceiptImage } from "@/lib/receipt-pipeline";
import { AppIcon } from "@/components/icons/AppIcon";
import { IconPicker } from "@/components/app/IconPicker";
import { CategorySelectWithCreate } from "@/components/app/CategorySelectWithCreate";
import { ReceiptPreview } from "@/components/app/ReceiptPreview";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Trash2, Upload } from "lucide-react";
import { FILTER_TABS, TxType } from "./types";
import { InstallmentFields } from "./InstallmentFields";
import { validateAndBuildTransaction } from "./transaction-form-utils";

interface TransactionEditFormProps {
  transaction: Transaction;
  accounts: Account[];
  onSave: (tx: Omit<Transaction, "id">) => void;
  onCancel: () => void;
  onDelete: () => void;
}

export function TransactionEditForm({
  transaction,
  accounts,
  onSave,
  onCancel,
  onDelete,
}: TransactionEditFormProps) {
  const [type, setType] = useState<TxType>(transaction.type);
  const [concept, setConcept] = useState(transaction.concept);
  const [amount, setAmount] = useState(
    String(transaction.installments?.totalAmount ?? transaction.amount),
  );
  const [category, setCategory] = useState(transaction.category);
  const [date, setDate] = useState(transaction.date.slice(0, 10));
  const [accountId, setAccountId] = useState(transaction.accountId ?? "");
  const [transferToAccountId, setTransferToAccountId] = useState(transaction.transferToAccountId ?? "");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(transaction.paymentMethod ?? "card");
  const [note, setNote] = useState(transaction.note ?? "");
  const [icon, setIcon] = useState<IconRef | undefined>(transaction.icon);
  const [receipt, setReceipt] = useState<string | undefined>(transaction.receipt);
  const [installmentMonths, setInstallmentMonths] = useState(
    transaction.installments?.months ?? 1,
  );
  const [alreadyPaidCount, setAlreadyPaidCount] = useState(
    transaction.installments?.alreadyPaidCount ?? 0,
  );

  const eligibleAccounts = useMemo(
    () => getEligibleAccountsForMethod(accounts, type, paymentMethod),
    [accounts, type, paymentMethod]
  );
  const selectedAccount = accounts.find((account) => account.id === accountId);
  const parsedAmount = Number(amount) || 0;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const payload = validateAndBuildTransaction({
      type,
      concept,
      amount,
      category,
      date,
      accountId,
      transferToAccountId,
      paymentMethod,
      note,
      icon,
      receipt,
      externalPayee: transaction.externalPayee,
      accounts,
      installmentMonths,
      alreadyPaidCount,
      settledEarlyAt: transaction.installments?.settledEarlyAt,
    });
    if (payload) onSave(payload);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-3 text-xs">
      <div className="grid grid-cols-4 gap-1">
        {FILTER_TABS.filter((t) => t.k !== "all").map((tab) => (
          <button
            key={tab.k}
            type="button"
            onClick={() => {
              const nextType = tab.k as TxType;
              setType(nextType);
              if (nextType !== "transfer") {
                setAccountId((prev) => resolveAccountForMethod(accounts, paymentMethod, prev));
              }
            }}
            className={`py-1.5 rounded-lg text-[11px] font-medium transition ${
              type === tab.k
                ? "bg-foreground text-background font-semibold"
                : "bg-muted/60 text-muted-foreground hover:bg-muted"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="flex justify-center py-1">
        <IconPicker value={icon} onChange={setIcon} />
      </div>

      <div>
        <Label className="text-[11px]">Concepto</Label>
        <Input
          value={concept}
          onChange={(e) => setConcept(e.target.value)}
          className="h-8 text-xs rounded-lg mt-1"
          placeholder="Ej. Cena familiar"
        />
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div>
          <Label className="text-[11px]">Monto</Label>
          <Input
            type="number"
            step="0.01"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className="h-8 text-xs rounded-lg mt-1 font-mono-tabular"
            placeholder="0.00"
          />
        </div>

        <div>
          <Label className="text-[11px]">Fecha</Label>
          <Input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="h-8 text-xs rounded-lg mt-1"
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div>
          <Label className="text-[11px]">Categoría</Label>
          <div className="mt-1">
            <CategorySelectWithCreate
              value={category}
              onChange={setCategory}
              triggerClassName="h-8 text-xs rounded-lg"
            />
          </div>
        </div>

        <div>
          <Label className="text-[11px]">Cuenta {type === "transfer" ? "origen" : ""}</Label>
          <Select value={accountId} onValueChange={setAccountId}>
            <SelectTrigger
              className={cn(
                "h-8 text-xs rounded-lg mt-1",
                !accountId && "text-muted-foreground/65 font-normal"
              )}
            >
              <SelectValue placeholder="Selecciona una..." />
            </SelectTrigger>
            <SelectContent>
              {eligibleAccounts.length > 0 ? (
                eligibleAccounts.map((a: Account) => (
                  <SelectItem key={a.id} value={a.id}>
                    {a.name}
                  </SelectItem>
                ))
              ) : (
                <div className="px-2.5 py-2 text-xs text-muted-foreground">
                  Sin cuentas compatibles
                </div>
              )}
            </SelectContent>
          </Select>
        </div>
      </div>

      <InstallmentFields
        type={type}
        account={selectedAccount}
        amount={parsedAmount}
        months={installmentMonths}
        alreadyPaidCount={alreadyPaidCount}
        onMonthsChange={setInstallmentMonths}
        onAlreadyPaidCountChange={setAlreadyPaidCount}
      />

      {type === "transfer" ? (
        <div>
          <Label className="text-[11px]">Cuenta destino</Label>
          <Select value={transferToAccountId} onValueChange={setTransferToAccountId}>
            <SelectTrigger
              className={cn(
                "h-8 text-xs rounded-lg mt-1",
                !transferToAccountId && "text-muted-foreground/65 font-normal"
              )}
            >
              <SelectValue placeholder="Selecciona una..." />
            </SelectTrigger>
            <SelectContent>
              {accounts
                .filter((a) => a.id !== accountId)
                .map((a: Account) => (
                  <SelectItem key={a.id} value={a.id}>
                    {a.name}
                  </SelectItem>
                ))}
            </SelectContent>
          </Select>
        </div>
      ) : (
        <div>
          <Label className="text-[11px]">Método de pago</Label>
          <Select
            value={paymentMethod}
            onValueChange={(v) => {
              const m = v as PaymentMethod;
              setPaymentMethod(m);
              setAccountId((prev) => resolveAccountForMethod(accounts, m, prev));
            }}
          >
            <SelectTrigger className="h-8 text-xs rounded-lg mt-1">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {(Object.keys(PAYMENT_METHOD_LABEL) as PaymentMethod[]).map((m) => (
                <SelectItem key={m} value={m}>
                  <span className="inline-flex items-center gap-1.5">
                    <AppIcon name={PAYMENT_METHOD_ICON[m]} className="w-3.5 h-3.5 shrink-0" />
                    <span>{PAYMENT_METHOD_LABEL[m]}</span>
                  </span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}

      <div>
        <Label className="text-[11px]">Nota (opcional)</Label>
        <Input
          value={note}
          onChange={(e) => setNote(e.target.value)}
          className="h-8 text-xs rounded-lg mt-1"
          placeholder="Detalles adicionales..."
        />
      </div>

      <div>
        <Label className="text-[11px]">Comprobante (opcional)</Label>
        <label
          htmlFor="edit-receipt-upload"
          className="flex items-center justify-center gap-2 h-8 px-3 rounded-lg border border-dashed border-border-subtle bg-muted/30 hover:bg-muted/60 text-xs text-muted-foreground hover:text-foreground cursor-pointer transition mt-1 active:scale-[0.99]"
        >
          <Upload className="size-3.5 text-primary shrink-0" strokeWidth={1.75} />
          <span className="truncate">
            {receipt ? "Comprobante adjuntado (toca para cambiar)" : "Adjuntar comprobante o imagen"}
          </span>
          <input
            id="edit-receipt-upload"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="sr-only"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (!file) return;
              try {
                const prepared = await prepareReceiptImage(file);
                setReceipt(prepared.dataUrl);
              } catch (err) {
                toast.error(err instanceof Error ? err.message : "No se pudo procesar el comprobante");
              }
            }}
          />
        </label>
        {receipt && (
          <ReceiptPreview
            receipt={receipt}
            compact
            className="mt-1.5"
            onRemove={() => setReceipt(undefined)}
          />
        )}
      </div>

      <div className="flex items-center justify-between pt-2">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={onDelete}
          className="text-xs text-destructive hover:bg-destructive/10"
        >
          <Trash2 className="size-3.5 mr-1" />
          Eliminar
        </Button>

        <div className="flex items-center gap-2">
          <Button type="button" variant="outline" size="sm" onClick={onCancel} className="text-xs">
            Cancelar
          </Button>
          <Button type="submit" size="sm" className="text-xs bg-primary text-primary-foreground font-medium">
            Guardar cambios
          </Button>
        </div>
      </div>
    </form>
  );
}
