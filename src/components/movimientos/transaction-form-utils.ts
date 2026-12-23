import { toast } from "sonner";
import {
  fmt,
  fromCents,
  resolveFirstBillingMonth,
  splitInstallmentCents,
  toCents,
  type Account,
  type IconRef,
  type InstallmentMeta,
  type PaymentMethod,
  type Transaction,
} from "@/lib/finance";
import {
  getEligibleAccountsForMethod,
  resolveTransferPaymentMethod,
  validateTransferAccounts,
} from "@/lib/payment-method-rules";
import type { TxType } from "./types";

interface ValidateTransactionInput {
  type: TxType;
  concept: string;
  amount: string;
  category: string;
  date: string;
  accountId: string;
  transferToAccountId: string;
  paymentMethod: PaymentMethod;
  note: string;
  icon?: IconRef;
  receipt?: string;
  externalPayee?: Transaction["externalPayee"];
  installmentMonths?: number;
  alreadyPaidCount?: number;
  settledEarlyAt?: string;
  accounts: Account[];
}

/**
 * Monthly installment amount (in currency units) using exact integer-cent splits.
 * Returns the full amount when months <= 1 or inputs are invalid.
 */
export function getInstallmentMonthlyAmount(
  amount: number,
  months: number,
  alreadyPaidCount = 0,
): number {
  const safeMonths = Math.trunc(months);
  if (!Number.isFinite(safeMonths) || safeMonths <= 1) return amount;
  const schedule = splitInstallmentCents(toCents(amount), safeMonths);
  const index = Math.min(Math.max(0, Math.trunc(alreadyPaidCount) || 0), safeMonths - 1);
  return fromCents(schedule[index] ?? 0);
}

/** Compact MSI badge used in transaction lists and detail views. */
export function formatInstallmentBadge(tx: {
  amount: number;
  installments?: InstallmentMeta;
}): string | null {
  const meta = tx.installments;
  if (!meta || meta.months <= 1) return null;
  if (meta.settledEarlyAt) return `${meta.months} MSI · Liquidado`;
  const monthly = getInstallmentMonthlyAmount(
    meta.totalAmount || tx.amount,
    meta.months,
    meta.alreadyPaidCount ?? 0,
  );
  return `${meta.months} MSI · ${fmt(monthly)}/mes`;
}

type InstallmentBuildResult =
  | { ok: true; value: InstallmentMeta | null }
  | { ok: false };

function buildInstallmentMeta(
  input: ValidateTransactionInput,
  dateObj: Date,
  selectedAccount: Account | undefined,
  parsedAmount: number,
): InstallmentBuildResult {
  if (input.type !== "expense" || selectedAccount?.type !== "credit_card") {
    return { ok: true, value: null };
  }
  const months = Math.trunc(input.installmentMonths ?? 1);
  if (months <= 1) return { ok: true, value: null };
  if (!Number.isFinite(months) || months < 2 || months > 60) {
    toast.error("Los meses sin intereses deben estar entre 2 y 60");
    return { ok: false };
  }
  const rawPaid = input.alreadyPaidCount ?? 0;
  const paid = Math.trunc(rawPaid);
  if (!Number.isFinite(rawPaid) || !Number.isInteger(rawPaid) || paid < 0 || paid >= months) {
    toast.error(`Las cuotas ya pagadas deben estar entre 0 y ${months - 1}`);
    return { ok: false };
  }
  return {
    ok: true,
    value: {
      months,
      totalAmount: parsedAmount,
      ...(paid > 0 ? { alreadyPaidCount: paid } : {}),
      firstBillingMonth: resolveFirstBillingMonth(dateObj, selectedAccount.creditCard?.cutDay),
      ...(input.settledEarlyAt ? { settledEarlyAt: input.settledEarlyAt } : {}),
    },
  };
}

export function validateAndBuildTransaction(
  input: ValidateTransactionInput,
): Omit<Transaction, "id"> | null {
  const parsedAmount = parseFloat(input.amount);
  if (!Number.isFinite(parsedAmount) || parsedAmount <= 0 || parsedAmount > 1e12) {
    toast.error("Ingresa un monto válido");
    return null;
  }
  if (!input.concept.trim()) {
    toast.error("El concepto es obligatorio");
    return null;
  }
  if (!input.date) {
    toast.error("Selecciona una fecha válida");
    return null;
  }
  const dateObj = new Date(`${input.date}T12:00:00`);
  if (isNaN(dateObj.getTime())) {
    toast.error("Fecha inválida");
    return null;
  }

  const eligibleAccounts = getEligibleAccountsForMethod(
    input.accounts,
    input.type,
    input.paymentMethod,
  );

  let resolvedMethod = input.paymentMethod;
  if (input.type === "transfer") {
    const transferCheck = validateTransferAccounts(
      input.accounts,
      input.accountId,
      input.transferToAccountId,
    );
    if (!transferCheck.valid) {
      toast.error(transferCheck.error);
      return null;
    }
    resolvedMethod = resolveTransferPaymentMethod(transferCheck.from, transferCheck.to);
  } else if (eligibleAccounts.length > 0 && !input.accountId) {
    toast.error("Selecciona una cuenta");
    return null;
  }

  const selectedAccount = input.accounts.find((account) => account.id === input.accountId);
  const installmentResult = buildInstallmentMeta(
    input,
    dateObj,
    selectedAccount,
    parsedAmount,
  );
  if (!installmentResult.ok) return null;
  const installments = installmentResult.value;

  return {
    type: input.type,
    concept: input.concept.trim(),
    amount: parsedAmount,
    category: input.category,
    date: dateObj.toISOString(),
    accountId: input.accountId || undefined,
    transferToAccountId: input.type === "transfer" ? input.transferToAccountId : undefined,
    paymentMethod: resolvedMethod,
    note: input.note.trim() || undefined,
    icon: input.icon,
    ...(input.type !== "transfer" && input.externalPayee
      ? { externalPayee: input.externalPayee }
      : {}),
    receipt: input.receipt,
    installments: installments ?? undefined,
  };
}
