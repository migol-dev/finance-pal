import { parseDateLocal } from "./date";
import { isIOweDebt } from "./debts";
import type { Account, Debt, Denomination, PaymentMethod, Transaction } from "./types";

/** Compute per-account balances by applying transactions to each account's initialBalance. */
export function computeBalances(accounts: Account[], transactions: Transaction[], debts: Debt[] = [], endDate?: Date) {
  const map: Record<string, number> = {};
  for (const a of accounts) map[a.id] = (a.initialBalance ?? 0);

  // Fallback helpers
  const cashAccount = accounts.find((x) => x.type === "cash");
  const bankAccount = accounts.find((x) => x.type === "bank") || cashAccount;
  const firstAccount = accounts[0];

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

    // Handle internal transfers specially: debit origin and credit destination
    if (t.type === "transfer" || t.transferToAccountId) {
      if (originId) {
        map[originId] = (map[originId] ?? 0) - Math.abs(t.amount);
      }
      // credit destination only if it exists among known accounts
      const destId = t.transferToAccountId;
      const destExists = destId && accounts.some((a) => a.id === destId);
      if (destExists) {
        map[destId!] = (map[destId!] ?? 0) + Math.abs(t.amount);
      }
      continue;
    }

    if (!originId || map[originId] === undefined) continue;

    // For normal transactions: incomes add, expenses and savings subtract
    const signed = (t.type === "income") ? Math.abs(t.amount) : -Math.abs(t.amount);
    map[originId] = (map[originId] ?? 0) + signed;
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
