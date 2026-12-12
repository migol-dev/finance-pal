import { useCallback, useMemo } from "react";
import { toast } from "sonner";
import { useFinanceData } from "@/hooks/useFinanceData";
import {
  MONTHS,
  MONTHS_SHORT,
  PAYMENT_METHOD_ICON,
  PAYMENT_METHOD_LABEL,
  PaymentMethod,
  Transaction,
  isFixedActiveInMonth,
  isIOweDebt,
  monthlyAmount,
  parseDateLocal,
} from "@/lib/finance";
import type {
  AnualTotals,
  CategoryBreakdownRow,
  DebtsYearSummary,
  MethodBreakdownRow,
  MonthRow,
  TopConceptRow,
} from "../types";

export function useAnualData() {
  const {
    fixedItems,
    transactions,
    debts,
    goals,
    activeYear,
    activeMonth,
    setActive,
    accounts,
    customCategories = [],
  } = useFinanceData();

  const buildMonthly = useCallback(
    (year: number): MonthRow[] => {
      return MONTHS.map((_, idx) => {
        let income = 0;
        let expense = 0;
        let saving = 0;

        for (const i of fixedItems) {
          if (!isFixedActiveInMonth(i, year, idx)) continue;
          const recordedForFixed = transactions
            .filter((t) => {
              if (t.fixedId !== i.id) return false;
              const d = parseDateLocal(t.date);
              return d.getFullYear() === year && d.getMonth() === idx;
            })
            .reduce((sum, t) => sum + t.amount, 0);
          const ma = Math.max(0, monthlyAmount(i) - recordedForFixed);
          if (i.type === "income_fixed") income += ma;
          else if (i.type === "saving_fixed") saving += ma;
          else expense += ma;
        }

        for (const t of transactions) {
          const d = parseDateLocal(t.date);
          if (d.getMonth() !== idx || d.getFullYear() !== year) continue;
          const isInternalTransfer =
            t.type === "transfer" ||
            (t.transferToAccountId && accounts.some((a) => a.id === t.transferToAccountId));
          if (isInternalTransfer) continue;
          if (t.type === "income") income += t.amount;
          else if (t.type === "saving") saving += t.amount;
          else expense += t.amount;
        }

        for (const dt of debts) {
          const isYoDebo = isIOweDebt(dt);
          const dd = parseDateLocal(dt.date);
          if (dd.getFullYear() === year && dd.getMonth() === idx) {
            if (!isYoDebo) expense += dt.amount;
          }
          for (const p of dt.payments || []) {
            const pd = parseDateLocal(p.date);
            if (pd.getFullYear() === year && pd.getMonth() === idx) {
              if (isYoDebo) {
                expense += p.amount;
              } else {
                income += p.amount;
              }
            }
          }
        }

        const tasa = income > 0 ? Math.max(0, (saving / income) * 100) : 0;
        return {
          mes: MONTHS_SHORT[idx],
          idx,
          Ingresos: Math.round(Math.max(0, income)),
          Gastos: Math.round(Math.max(0, expense)),
          Ahorros: Math.round(Math.max(0, saving)),
          Neto: Math.round(income - expense - saving),
          Tasa: Math.round(tasa * 10) / 10,
        };
      });
    },
    [fixedItems, transactions, debts, accounts]
  );

  const monthly = useMemo<MonthRow[]>(() => buildMonthly(activeYear), [buildMonthly, activeYear]);
  const monthlyPrev = useMemo<MonthRow[]>(() => buildMonthly(activeYear - 1), [buildMonthly, activeYear]);

  const totals = useMemo<AnualTotals>(() => {
    return monthly.reduce(
      (a, b) => ({
        income: a.income + b.Ingresos,
        expense: a.expense + b.Gastos,
        saving: a.saving + b.Ahorros,
        net: a.net + b.Neto,
      }),
      { income: 0, expense: 0, saving: 0, net: 0 }
    );
  }, [monthly]);

  const totalsPrev = useMemo<AnualTotals>(() => {
    return monthlyPrev.reduce(
      (a, b) => ({
        income: a.income + b.Ingresos,
        expense: a.expense + b.Gastos,
        saving: a.saving + b.Ahorros,
        net: a.net + b.Neto,
      }),
      { income: 0, expense: 0, saving: 0, net: 0 }
    );
  }, [monthlyPrev]);

  const avg = useMemo<AnualTotals>(
    () => ({
      income: totals.income / 12,
      expense: totals.expense / 12,
      saving: totals.saving / 12,
      net: totals.net / 12,
    }),
    [totals]
  );

  const savingsRate = totals.income > 0 ? (totals.saving / totals.income) * 100 : 0;

  const monthsWithActivity = useMemo(
    () => monthly.filter((m) => m.Ingresos + m.Gastos + m.Ahorros > 0),
    [monthly]
  );
  const bestNet = useMemo(
    () => (monthsWithActivity.length ? [...monthsWithActivity].sort((a, b) => b.Neto - a.Neto)[0] : null),
    [monthsWithActivity]
  );
  const worstNet = useMemo(
    () => (monthsWithActivity.length ? [...monthsWithActivity].sort((a, b) => a.Neto - b.Neto)[0] : null),
    [monthsWithActivity]
  );
  const topExpenseMonth = useMemo(
    () => (monthsWithActivity.length ? [...monthsWithActivity].sort((a, b) => b.Gastos - a.Gastos)[0] : null),
    [monthsWithActivity]
  );

  const byCategory = useMemo<CategoryBreakdownRow[]>(() => {
    const map: Record<string, number> = {};
    fixedItems
      .filter((i) => i.type === "expense_fixed" || i.type === "expense_variable")
      .forEach((i) => {
        let total = 0;
        for (let m = 0; m < 12; m++) {
          if (!isFixedActiveInMonth(i, activeYear, m)) continue;
          const recordedForFixed = transactions
            .filter((t) => {
              if (t.fixedId !== i.id || t.type !== "expense") return false;
              const d = parseDateLocal(t.date);
              return d.getFullYear() === activeYear && d.getMonth() === m;
            })
            .reduce((sum, t) => sum + t.amount, 0);
          total += Math.max(0, monthlyAmount(i) - recordedForFixed);
        }
        if (total > 0) map[i.category] = (map[i.category] || 0) + total;
      });

    transactions
      .filter((t) => t.type === "expense" && parseDateLocal(t.date).getFullYear() === activeYear)
      .forEach((t) => {
        if (
          t.type === "transfer" ||
          (t.transferToAccountId && accounts.some((a) => a.id === t.transferToAccountId))
        )
          return;
        map[t.category] = (map[t.category] || 0) + t.amount;
      });

    return Object.entries(map)
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value);
  }, [fixedItems, transactions, activeYear, accounts]);

  const topConcepts = useMemo<TopConceptRow[]>(() => {
    const map: Record<string, { amount: number; count: number; sample: Transaction }> = {};
    transactions
      .filter((t) => t.type === "expense" && parseDateLocal(t.date).getFullYear() === activeYear)
      .forEach((t) => {
        if (
          t.type === "transfer" ||
          (t.transferToAccountId && accounts.some((a) => a.id === t.transferToAccountId))
        )
          return;
        const k = t.concept.trim();
        if (!map[k]) map[k] = { amount: 0, count: 0, sample: t };
        map[k].amount += t.amount;
        map[k].count += 1;
      });

    return Object.entries(map)
      .map(([name, v]) => ({ name, ...v }))
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 8);
  }, [transactions, activeYear, accounts]);

  const byMethod = useMemo<MethodBreakdownRow[]>(() => {
    const map: Record<PaymentMethod, number> = { cash: 0, transfer: 0, card: 0, other: 0 };
    transactions
      .filter((t) => t.type === "expense" && parseDateLocal(t.date).getFullYear() === activeYear)
      .forEach((t) => {
        if (
          t.paymentMethod &&
          !(
            t.type === "transfer" ||
            (t.transferToAccountId && accounts.some((a) => a.id === t.transferToAccountId))
          )
        ) {
          map[t.paymentMethod] += t.amount;
        }
      });

    fixedItems
      .filter((i) => i.type === "expense_fixed" || i.type === "expense_variable")
      .forEach((i) => {
        if (!i.paymentMethod) return;
        let total = 0;
        for (let m = 0; m < 12; m++) {
          if (!isFixedActiveInMonth(i, activeYear, m)) continue;
          const recordedForFixed = transactions
            .filter((t) => {
              if (t.fixedId !== i.id || t.type !== "expense") return false;
              const d = parseDateLocal(t.date);
              return d.getFullYear() === activeYear && d.getMonth() === m;
            })
            .reduce((sum, t) => sum + t.amount, 0);
          total += Math.max(0, monthlyAmount(i) - recordedForFixed);
        }
        map[i.paymentMethod] += total;
      });

    return (Object.keys(map) as PaymentMethod[])
      .map((k) => ({
        key: k,
        name: PAYMENT_METHOD_LABEL[k],
        iconId: PAYMENT_METHOD_ICON[k],
        value: Math.round(map[k]),
      }))
      .filter((x) => x.value > 0)
      .sort((a, b) => b.value - a.value);
  }, [transactions, fixedItems, activeYear, accounts]);

  const goalsThisYear = useMemo(
    () =>
      goals.map((g) => {
        const contribsYear = (g.contributions ?? [])
          .filter((c) => parseDateLocal(c.date).getFullYear() === activeYear)
          .reduce((s, c) => s + c.amount, 0);
        return { goal: g, contribsYear };
      }),
    [goals, activeYear]
  );

  const debtsYear = useMemo<DebtsYearSummary>(() => {
    const meDeben = debts.filter((d) => !isIOweDebt(d));
    const lent = meDeben
      .filter((d) => parseDateLocal(d.date).getFullYear() === activeYear)
      .reduce((s, d) => s + d.amount, 0);
    const collected = meDeben
      .flatMap((d) => d.payments || [])
      .filter((p) => parseDateLocal(p.date).getFullYear() === activeYear)
      .reduce((s, p) => s + p.amount, 0);
    const outstanding = meDeben.reduce((s, d) => {
      const paid = (d.payments || []).reduce((a, p) => a + p.amount, 0);
      return s + Math.max(0, d.amount - paid);
    }, 0);
    return { lent, collected, outstanding };
  }, [debts, activeYear]);

  const exportCsv = useCallback(() => {
    const rows = [["Mes", "Ingresos", "Gastos", "Ahorros", "Neto", "Tasa de ahorro %"]];
    monthly.forEach((m) =>
      rows.push([
        m.mes,
        String(m.Ingresos),
        String(m.Gastos),
        String(m.Ahorros),
        String(m.Neto),
        String(m.Tasa),
      ])
    );
    rows.push([
      "TOTAL",
      String(totals.income),
      String(totals.expense),
      String(totals.saving),
      String(totals.net),
      String(savingsRate.toFixed(1)),
    ]);
    const csv = rows.map((r) => r.join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    if (typeof URL !== "undefined" && typeof URL.createObjectURL === "function") {
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `resumen-${activeYear}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    }
    toast.success(`Exportado resumen-${activeYear}.csv`);
  }, [monthly, totals, savingsRate, activeYear]);

  const maxMonthValue = useMemo(() => {
    return Math.max(1, ...monthly.map((m) => Math.max(m.Ingresos, m.Gastos, m.Ahorros)));
  }, [monthly]);

  return {
    activeYear,
    activeMonth,
    setActive,
    customCategories,
    monthly,
    totals,
    totalsPrev,
    avg,
    savingsRate,
    bestNet,
    worstNet,
    topExpenseMonth,
    byCategory,
    topConcepts,
    byMethod,
    goalsThisYear,
    debtsYear,
    maxMonthValue,
    exportCsv,
  };
}
