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
  analyzeGoalFundingPool,
  buildGoalSpendMeta,
  fromCents,
  toCents,
} from "@/lib/finance";
import { useFinanceData } from "@/hooks/useFinanceData";
import { getEligibleAccountsForMethod, resolveAccountForMethod } from "@/lib/payment-method-rules";
import { prepareReceiptImage } from "@/lib/receipt-pipeline";
import { AppIcon } from "@/components/icons/AppIcon";
import { IconPicker } from "@/components/app/IconPicker";
import { CategorySelectWithCreate } from "@/components/app/CategorySelectWithCreate";
import { ReceiptPreview } from "@/components/app/ReceiptPreview";
import { BudgetImpactBadge } from "@/components/presupuestos/BudgetImpactBadge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Upload } from "lucide-react";
import { FILTER_TABS, TxType } from "./types";
import { InstallmentFields } from "./InstallmentFields";
import { GoalFundingField } from "./GoalFundingField";
import {
  getInstallmentMonthlyAmount,
  validateAndBuildTransaction,
} from "./transaction-form-utils";

interface TransactionCreateFormProps {
  defaultType: TxType;
  accounts: Account[];
  activeYear: number;
  activeMonth: number;
  onSave: (tx: Omit<Transaction, "id">) => void;
  onCancel: () => void;
}

export function TransactionCreateForm({
  defaultType,
  accounts,
  activeYear,
  activeMonth,
  onSave,
  onCancel,
}: TransactionCreateFormProps) {
  const pad = (n: number) => String(n).padStart(2, "0");
  const today = new Date();
  const maxDayInMonth = new Date(activeYear, activeMonth + 1, 0).getDate();
  const defaultDateStr = `${activeYear}-${pad(activeMonth + 1)}-${pad(Math.min(today.getDate(), maxDayInMonth))}`;

  const bankAccounts = accounts.filter((a: Account) => a.type !== "cash");
  const initialMethod: PaymentMethod =
    bankAccounts.length === 0 && accounts.some((a: Account) => a.type === "cash")
      ? "cash"
      : "card";

  const [type, setType] = useState<TxType>(defaultType);
  const [concept, setConcept] = useState("");
  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState(defaultType === "income" ? "Trabajo / Sueldo" : "Alimentación");
  const [date, setDate] = useState(defaultDateStr);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(initialMethod);
  const [accountId, setAccountId] = useState(() =>
    defaultType === "transfer"
      ? accounts.length <= 2
        ? accounts[0]?.id ?? ""
        : ""
      : resolveAccountForMethod(accounts, initialMethod)
  );
  const [transferToAccountId, setTransferToAccountId] = useState(accounts[1]?.id ?? "");
  const [note, setNote] = useState("");
  const [icon, setIcon] = useState<IconRef | undefined>(undefined);
  const [receipt, setReceipt] = useState<string | undefined>(undefined);
  const { goals = [], transactions = [] } = useFinanceData();
  const [installmentMonths, setInstallmentMonths] = useState(1);
  const [alreadyPaidCount, setAlreadyPaidCount] = useState(0);
  const [selectedGoalId, setSelectedGoalId] = useState("");
  const [goalCountInBudget, setGoalCountInBudget] = useState(false);

  const eligibleAccounts = useMemo(
    () => getEligibleAccountsForMethod(accounts, type, paymentMethod),
    [accounts, type, paymentMethod]
  );
  const selectedAccount = accounts.find((account) => account.id === accountId);
  const selectedGoal = goals.find((g) => g.id === selectedGoalId);
  const parsedAmount = Number(amount) || 0;
  const isCardExpense = type === "expense" && selectedAccount?.type === "credit_card";
  const goalFundedAvailable = useMemo(
    () =>
      selectedGoal
        ? fromCents(analyzeGoalFundingPool(selectedGoal, transactions, accounts).availableInGoalCents)
        : 0,
    [selectedGoal, transactions, accounts],
  );
  const countableBaseAmount =
    type === "expense" && selectedGoal && !goalCountInBudget
      ? Math.max(0, parsedAmount - goalFundedAvailable)
      : parsedAmount;
  const budgetAmount =
    isCardExpense && installmentMonths > 1
      ? getInstallmentMonthlyAmount(countableBaseAmount, installmentMonths, alreadyPaidCount)
      : countableBaseAmount;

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
      accounts,
      installmentMonths,
      alreadyPaidCount,
    });
    if (!payload) return;
    if (type === "expense" && selectedGoal) {
      const built = buildGoalSpendMeta({
        goal: selectedGoal,
        expenseAmountCents: toCents(payload.amount),
        payingAccountId: payload.accountId,
        transactions,
        accounts,
        countInBudget: goalCountInBudget,
      });
      onSave({ ...payload, goalMeta: built.goalMeta });
      return;
    }
    onSave(payload);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-3 text-xs pt-1">
      <div className="grid grid-cols-4 gap-1.5">
        {FILTER_TABS.filter((t) => t.k !== "all").map((tab) => (
          <button
            key={tab.k}
            type="button"
            onClick={() => {
              const nextType = tab.k as TxType;
              setType(nextType);
              if (tab.k === "income") setCategory("Trabajo / Sueldo");
              else if (tab.k === "saving") setCategory("Ahorro e Inversión");
              else setCategory("Alimentación");
              if (nextType === "transfer") {
                setAccountId((prev) => {
                  const nextOrigin = prev || (accounts.length <= 2 ? accounts[0]?.id ?? "" : "");
                  if (nextOrigin && transferToAccountId === nextOrigin) {
                    const alt = accounts.find((a) => a.id !== nextOrigin);
                    setTransferToAccountId(alt?.id ?? "");
                  }
                  return nextOrigin;
                });
              } else {
                setAccountId((prev) => resolveAccountForMethod(accounts, paymentMethod, prev));
              }
            }}
            className={`py-2 rounded-lg text-xs font-medium transition ${
              type === tab.k
                ? "bg-foreground text-background font-semibold shadow-xs"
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
        <Label className="text-xs">Concepto</Label>
        <Input
          autoFocus
          value={concept}
          onChange={(e) => setConcept(e.target.value)}
          className="h-9 text-xs rounded-lg mt-1"
          placeholder={type === "transfer" ? "Traspaso entre cuentas" : "Ej. Compra de despensa"}
        />
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        <div>
          <Label className="text-xs">Monto ($)</Label>
          <Input
            type="number"
            step="0.01"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className="h-9 text-sm font-bold rounded-lg mt-1 font-mono-tabular"
            placeholder="0.00"
          />
        </div>

        <div>
          <Label className="text-xs">Fecha</Label>
          <Input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="h-9 text-xs rounded-lg mt-1"
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        <div>
          <Label className="text-xs">Categoría</Label>
          <div className="mt-1">
            <CategorySelectWithCreate
              value={category}
              onChange={setCategory}
              triggerClassName="h-9 text-xs rounded-lg"
            />
          </div>
        </div>

        <div>
          <Label className="text-xs">Cuenta {type === "transfer" ? "origen" : ""}</Label>
          <Select value={accountId} onValueChange={setAccountId}>
            <SelectTrigger
              className={cn(
                "h-9 text-xs rounded-lg mt-1",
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

      <GoalFundingField
        type={type}
        goals={goals}
        transactions={transactions}
        accounts={accounts}
        selectedGoalId={selectedGoalId}
        onGoalChange={setSelectedGoalId}
        amount={parsedAmount}
        countInBudget={goalCountInBudget}
        onCountInBudgetChange={setGoalCountInBudget}
      />

      <BudgetImpactBadge
        type={type}
        category={category}
        amount={budgetAmount}
        date={date}
      />

      {type === "transfer" ? (
        <div>
          <Label className="text-xs">Cuenta destino</Label>
          <Select value={transferToAccountId} onValueChange={setTransferToAccountId}>
            <SelectTrigger
              className={cn(
                "h-9 text-xs rounded-lg mt-1",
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
          <Label className="text-xs">Método de pago</Label>
          <Select
            value={paymentMethod}
            onValueChange={(v) => {
              const m = v as PaymentMethod;
              setPaymentMethod(m);
              setAccountId((prev) => resolveAccountForMethod(accounts, m, prev));
            }}
          >
            <SelectTrigger className="h-9 text-xs rounded-lg mt-1">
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
        <Label className="text-xs">Nota (opcional)</Label>
        <Input
          value={note}
          onChange={(e) => setNote(e.target.value)}
          className="h-9 text-xs rounded-lg mt-1"
          placeholder="Añade un detalle o referencia..."
        />
      </div>

      <div>
        <Label className="text-xs">Comprobante (opcional)</Label>
        <label
          htmlFor="new-receipt-upload"
          className="flex items-center justify-center gap-2 h-9 px-3 rounded-lg border border-dashed border-border-subtle bg-muted/30 hover:bg-muted/60 text-xs text-muted-foreground hover:text-foreground cursor-pointer transition mt-1 active:scale-[0.99]"
        >
          <Upload className="size-3.5 text-primary shrink-0" strokeWidth={1.75} />
          <span className="truncate">
            {receipt ? "Comprobante adjuntado (toca para cambiar)" : "Adjuntar imagen o comprobante"}
          </span>
          <input
            id="new-receipt-upload"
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
            className="mt-2"
            onRemove={() => setReceipt(undefined)}
          />
        )}
      </div>

      <div className="flex justify-end gap-2 pt-3">
        <Button type="button" variant="outline" size="sm" onClick={onCancel} className="text-xs rounded-lg">
          Cancelar
        </Button>
        <Button type="submit" size="sm" className="text-xs rounded-lg bg-primary text-primary-foreground font-medium">
          Registrar movimiento
        </Button>
      </div>
    </form>
  );
}
