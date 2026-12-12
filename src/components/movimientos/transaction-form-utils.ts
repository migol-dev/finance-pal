import { toast } from "sonner";
import type { Account, IconRef, PaymentMethod, Transaction } from "@/lib/finance";
import { getEligibleAccountsForMethod } from "@/lib/payment-method-rules";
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
  accounts: Account[];
}

/**
 * Validates create/edit transaction form fields and builds a sanitized payload.
 * Returns null and displays a toast on validation failure.
 */
export function validateAndBuildTransaction(
  input: ValidateTransactionInput
): Omit<Transaction, "id"> | null {
  const parsedAmount = parseFloat(input.amount);
  if (isNaN(parsedAmount) || parsedAmount <= 0) {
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
    input.paymentMethod
  );

  if (input.type === "transfer") {
    if (!input.accountId) {
      toast.error("Selecciona la cuenta origen");
      return null;
    }
    if (!input.transferToAccountId) {
      toast.error("Selecciona la cuenta destino");
      return null;
    }
    if (input.accountId === input.transferToAccountId) {
      toast.error("La cuenta origen y destino no pueden ser la misma");
      return null;
    }
  } else if (eligibleAccounts.length > 0 && !input.accountId) {
    toast.error("Selecciona una cuenta");
    return null;
  }

  return {
    type: input.type,
    concept: input.concept.trim(),
    amount: parsedAmount,
    category: input.category,
    date: dateObj.toISOString(),
    accountId: input.accountId || undefined,
    transferToAccountId: input.type === "transfer" ? input.transferToAccountId : undefined,
    paymentMethod: input.paymentMethod,
    note: input.note.trim() || undefined,
    icon: input.icon,
    ...(input.externalPayee ? { externalPayee: input.externalPayee } : {}),
    receipt: input.receipt,
  };
}
