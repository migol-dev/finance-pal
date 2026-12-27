import { parseDateLocal } from "./date";
import { isIOweDebt } from "./debts";
import type { Account, Debt, Denomination, Goal, PaymentMethod, Transaction } from "./types";
import { fromCents, getTrackedPrincipalCents } from "../credit/installments";

export function isInternalTransferTx(tx: Pick<Transaction, "type" | "transferToAccountId">): boolean {
  return tx.type === "transfer" || Boolean(tx.transferToAccountId);
}

/** Compute per-account balances by applying transactions to each account's initialBalance. */
export function computeBalances(
  accounts: Account[],
  transactions: Transaction[],
  debts: Debt[] = [],
  endDate?: Date,
  goals: Goal[] = [],
) {
  const map: Record<string, number> = {};
  for (const a of accounts) map[a.id] = (a.initialBalance ?? 0);

  // Fallback helpers (credit cards and investments never act as cash fallbacks)
  const cashAccount = accounts.find((x) => x.type === "cash");
  const bankAccount = accounts.find((x) => x.type === "bank") || cashAccount;
  const firstAccount = accounts.find(
    (x) => x.type !== "credit_card" && x.type !== "investment",
  );

  const getFallbackId = (method?: PaymentMethod) => {
    if (method === "cash") return cashAccount?.id;
    if (method === "transfer" || method === "card") return bankAccount?.id;
    // For "other" or undefined, default to cash if it exists
    return cashAccount?.id ?? firstAccount?.id;
  };

  const endTs = endDate ? endDate.getTime() : Infinity;

  for (const t of transactions) {
    const d = parseDateLocal(t.date);
    if (d.getTime() > endTs) continue;

    // Determine origin account: prefer explicit accountId, fall back based on payment method
    const originId = t.accountId ?? getFallbackId(t.paymentMethod);

    // Handle internal transfers specially: debit known origin and credit known destination
    if (isInternalTransferTx(t)) {
      if (originId && map[originId] !== undefined) {
        map[originId] -= Math.abs(t.amount);
      }
      const destId = t.transferToAccountId;
      if (destId && map[destId] !== undefined) {
        map[destId] += Math.abs(t.amount);
      }
      continue;
    }

    if (!originId || map[originId] === undefined) continue;

    // For normal transactions: incomes add, expenses and savings subtract.
    // MSI purchases with installments already paid before the app only add
    // the tracked remaining principal to the card ledger (no phantom debt).
    let amount = Math.abs(t.amount);
    if (
      t.type === "expense" &&
      t.installments &&
      (t.installments.alreadyPaidCount ?? 0) > 0
    ) {
      amount = fromCents(getTrackedPrincipalCents(t));
    }
    const signed = t.type === "income" ? amount : -amount;
    map[originId] = (map[originId] ?? 0) + signed;

    // Goal-funded expenses release previously deducted savings back to their origin accounts
    // so money already set aside via `saving` transactions is never double-deducted.
    if (t.type === "expense" && t.goalMeta?.accountReleases?.length) {
      for (const rel of t.goalMeta.accountReleases) {
        if (rel.accountId && rel.cents > 0 && map[rel.accountId] !== undefined) {
          map[rel.accountId] += fromCents(rel.cents);
        }
      }
    }
  }

  // Surplus returned from finalized goals to liquid accounts
  for (const g of goals) {
    for (const disp of g.surplusDispositions ?? []) {
      if (disp.kind !== "return_to_account" || !disp.accountReleases?.length) continue;
      if (parseDateLocal(disp.date).getTime() > endTs) continue;
      for (const rel of disp.accountReleases) {
        if (rel.accountId && rel.cents > 0 && map[rel.accountId] !== undefined) {
          map[rel.accountId] += fromCents(rel.cents);
        }
      }
    }
  }

  // Also include debt-related movements
  for (const d of debts) {
    const isYoDebo = isIOweDebt(d);
    const debtDate = parseDateLocal(d.date);
    if (debtDate.getTime() <= endTs) {
      // ONLY apply to balance if accountId is explicitly set for the debt creation
      // This prevents "surprise" negative balances from old debts with no account assigned.
      if (d.accountId && map[d.accountId] !== undefined) {
        if (isYoDebo) {
          map[d.accountId] += d.amount;
        } else {
          map[d.accountId] -= d.amount;
        }
      }
    }

    for (const p of (d.payments || [])) {
      const payDate = parseDateLocal(p.date);
      if (payDate.getTime() <= endTs) {
        // For payments, if no accountId is set, fall back to payment method
        const payAccountId = p.accountId ?? getFallbackId(p.paymentMethod);
        if (payAccountId && map[payAccountId] !== undefined) {
          if (isYoDebo) {
            map[payAccountId] -= p.amount;
          } else {
            map[payAccountId] += p.amount;
          }
        }
      }
    }
  }

  return map;
}

export function cashTotalFromDenominations(denoms?: Denomination[]) {
  if (!Array.isArray(denoms) || denoms.length === 0) return 0;
  return denoms.reduce((acc, d) => acc + (d.value * (d.count || 0)), 0);
}
