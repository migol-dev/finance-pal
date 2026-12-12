import { Debt, isIOweDebt } from "@/lib/finance";

export type DebtDirectionFilter = "all" | "me_deben" | "yo_debo";
export type DebtStatusFilter = "all" | "pending" | "settled";

export interface DebtTotals {
  totalLent: number;
  collectedLent: number;
  pendingToCollect: number;
  totalBorrowed: number;
  paidBorrowed: number;
  pendingToPay: number;
  netBalance: number;
}

export interface PersonDebtSummary {
  person: string;
  total: number;
  paid: number;
  pending: number;
  count: number;
  settled: number;
}

export const localDateNow = () => {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

export function totalDebtPaid(d: Debt): number {
  return (d.payments ?? []).reduce((a, p) => a + p.amount, 0);
}

export function getDebtAmortization(d: Debt) {
  const paid = totalDebtPaid(d);
  const pending = Math.max(0, d.amount - paid);
  const pct = d.amount > 0 ? Math.min(100, (paid / d.amount) * 100) : 0;
  const settled = pending <= 0.0001;
  return { paid, pending, pct, settled };
}

export function computeDebtTotals(debts: Debt[]): DebtTotals {
  let totalLent = 0;
  let collectedLent = 0;
  let totalBorrowed = 0;
  let paidBorrowed = 0;

  debts.forEach((d) => {
    const { paid } = getDebtAmortization(d);
    if (isIOweDebt(d)) {
      totalBorrowed += d.amount;
      paidBorrowed += paid;
    } else {
      totalLent += d.amount;
      collectedLent += paid;
    }
  });

  const pendingToCollect = Math.max(0, totalLent - collectedLent);
  const pendingToPay = Math.max(0, totalBorrowed - paidBorrowed);
  const netBalance = pendingToCollect - pendingToPay;

  return {
    totalLent,
    collectedLent,
    pendingToCollect,
    totalBorrowed,
    paidBorrowed,
    pendingToPay,
    netBalance,
  };
}

export function computeDebtsPerPerson(debts: Debt[]): PersonDebtSummary[] {
  const map = new Map<string, PersonDebtSummary>();

  debts.forEach((d) => {
    const key = d.person.trim().toLowerCase();
    const cur = map.get(key) ?? {
      person: d.person,
      total: 0,
      paid: 0,
      pending: 0,
      count: 0,
      settled: 0,
    };
    const { paid, pending, settled } = getDebtAmortization(d);
    cur.total += d.amount;
    cur.paid += paid;
    cur.pending += pending;
    cur.count += 1;
    if (settled) cur.settled += 1;
    map.set(key, cur);
  });

  return Array.from(map.values()).sort((a, b) => b.pending - a.pending);
}
