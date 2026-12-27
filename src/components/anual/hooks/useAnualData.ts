import { useCallback, useMemo } from "react";
import { toast } from "sonner";
import { useFinanceData } from "@/hooks/useFinanceData";
import {
  buildAnnualSummaryCsv,
  deliverExportFile,
  type ReportExportPrivacyOptions,
} from "@/lib/export";
import {
  MONTHS,
  MONTHS_SHORT,
  PAYMENT_METHOD_ICON,
  PAYMENT_METHOD_LABEL,
  PaymentMethod,
  Transaction,
  isFixedActiveInMonth,
  fromCents,
  getEffectiveExpenseCentsForMonth,
  getGoalLifecycleState,
  getGoalReleasedCentsForMonth,
  isInternalTransferTx,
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

function effectiveYearExpense(tx: Transaction, year: number): number {
  let cents = 0;
  for (let month = 0; month < 12; month += 1) {
    cents += getEffectiveExpenseCentsForMonth(tx, year, month);
  }
  return fromCents(cents);
}

function fixedPlannedForMonth(item: { frequency: string; amount: number; active: boolean; startDate: string; endDate: string; payWeekDay?: number }, year: number, month: number): number {
  if (item.frequency === "weekly" && typeof item.payWeekDay === "number") {
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const start = parseDateLocal(item.startDate);
    const end = parseDateLocal(item.endDate);
    let count = 0;
    for (let d = 1; d <= daysInMonth; d += 1) {
      const dt = new Date(year, month, d);
      if (dt < start || dt > end) continue;
      if (dt.getDay() === item.payWeekDay) count += 1;
    }
    return item.amount * count;
  }
  return monthlyAmount(item as Parameters<typeof monthlyAmount>[0]);
}

function roundCents(n: number): number {
  return Math.round(n * 100) / 100;
}

export function useAnualData() {
  const {
    fixedItems,
    transactions,
    debts,
    goals,
    activeYear,
    activeMonth,
    setActive,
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
          const expectedTxType =
            i.type === "income_fixed" ? "income" : i.type === "saving_fixed" ? "saving" : "expense";
          const recordedForFixed = transactions
            .filter((t) => {
              if (t.fixedId !== i.id || t.type !== expectedTxType) return false;
              const d = parseDateLocal(t.date);
              return d.getFullYear() === year && d.getMonth() === idx;
            })
            .reduce((sum, t) => sum + t.amount, 0);
          const ma = Math.max(0, fixedPlannedForMonth(i, year, idx) - recordedForFixed);
          if (i.type === "income_fixed") income += ma;
          else if (i.type === "saving_fixed") saving += ma;
          else expense += ma;
        }

        for (const t of transactions) {
          if (isInternalTransferTx(t)) continue;
          if (t.type === "expense") {
            expense += fromCents(getEffectiveExpenseCentsForMonth(t, year, idx));
            continue;
          }
          const d = parseDateLocal(t.date);
          if (d.getMonth() !== idx || d.getFullYear() !== year) continue;
          if (t.type === "income") {
            if (t.category !== "Meta") income += t.amount;
            else saving -= t.amount;
          } else if (t.type === "saving") {
            saving += t.amount;
          }
        }

        const releasedFromGoals = fromCents(
          getGoalReleasedCentsForMonth(transactions, goals, year, idx),
        );
        saving -= releasedFromGoals;

        const safeIncome = roundCents(Math.max(0, income));
        const safeExpense = roundCents(Math.max(0, expense));
        const safeSaving = roundCents(Math.max(0, saving));
        const tasa = safeIncome > 0 ? Math.max(0, (safeSaving / safeIncome) * 100) : 0;
        return {
          mes: MONTHS_SHORT[idx],
          idx,
          Ingresos: safeIncome,
          Gastos: safeExpense,
          Ahorros: safeSaving,
          Neto: roundCents(safeIncome - safeExpense - saving),
          Tasa: Math.round(tasa * 10) / 10,
        };
      });
    },
    [fixedItems, transactions, goals]
  );

  const monthly = useMemo<MonthRow[]>(() => buildMonthly(activeYear), [buildMonthly, activeYear]);
  const monthlyPrev = useMemo<MonthRow[]>(() => buildMonthly(activeYear - 1), [buildMonthly, activeYear]);

  const totals = useMemo<AnualTotals>(() => {
    const sum = monthly.reduce(
      (a, b) => ({
        income: a.income + b.Ingresos,
        expense: a.expense + b.Gastos,
        saving: a.saving + b.Ahorros,
        net: 0,
      }),
      { income: 0, expense: 0, saving: 0, net: 0 }
    );
    const income = roundCents(sum.income);
    const expense = roundCents(sum.expense);
    const saving = roundCents(sum.saving);
    return { income, expense, saving, net: roundCents(income - expense - saving) };
  }, [monthly]);

  const totalsPrev = useMemo<AnualTotals>(() => {
    const sum = monthlyPrev.reduce(
      (a, b) => ({
        income: a.income + b.Ingresos,
        expense: a.expense + b.Gastos,
        saving: a.saving + b.Ahorros,
        net: 0,
      }),
      { income: 0, expense: 0, saving: 0, net: 0 }
    );
    const income = roundCents(sum.income);
    const expense = roundCents(sum.expense);
    const saving = roundCents(sum.saving);
    return { income, expense, saving, net: roundCents(income - expense - saving) };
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
          total += Math.max(0, fixedPlannedForMonth(i, activeYear, m) - recordedForFixed);
        }
        if (total > 0) map[i.category] = (map[i.category] || 0) + total;
      });

    transactions
      .filter((t) => t.type === "expense")
      .forEach((t) => {
        if (isInternalTransferTx(t)) return;
        const amount = effectiveYearExpense(t, activeYear);
        if (amount > 0) map[t.category] = (map[t.category] || 0) + amount;
      });

    return Object.entries(map)
      .map(([name, value]) => ({ name, value: roundCents(value) }))
      .sort((a, b) => b.value - a.value);
  }, [fixedItems, transactions, activeYear]);

  const topConcepts = useMemo<TopConceptRow[]>(() => {
    const map: Record<string, { amount: number; count: number; sample: Transaction }> = {};
    transactions
      .filter((t) => t.type === "expense")
      .forEach((t) => {
        if (isInternalTransferTx(t)) return;
        const amount = effectiveYearExpense(t, activeYear);
        if (amount <= 0) return;
        const k = t.concept.trim();
        if (!map[k]) map[k] = { amount: 0, count: 0, sample: t };
        map[k].amount += amount;
        map[k].count += 1;
      });

    return Object.entries(map)
      .map(([name, v]) => ({ name, ...v, amount: roundCents(v.amount) }))
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 8);
  }, [transactions, activeYear]);

  const byMethod = useMemo<MethodBreakdownRow[]>(() => {
    const map: Record<PaymentMethod, number> = { cash: 0, transfer: 0, card: 0, other: 0 };
    transactions
      .filter((t) => t.type === "expense")
      .forEach((t) => {
        if (t.paymentMethod && !isInternalTransferTx(t)) {
          map[t.paymentMethod] += effectiveYearExpense(t, activeYear);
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
          total += Math.max(0, fixedPlannedForMonth(i, activeYear, m) - recordedForFixed);
        }
        map[i.paymentMethod] += total;
      });

    return (Object.keys(map) as PaymentMethod[])
      .map((k) => ({
        key: k,
        name: PAYMENT_METHOD_LABEL[k],
        iconId: PAYMENT_METHOD_ICON[k],
        value: roundCents(map[k]),
      }))
      .filter((x) => x.value > 0)
      .sort((a, b) => b.value - a.value);
  }, [transactions, fixedItems, activeYear]);

  const goalsThisYear = useMemo(
    () =>
      goals.map((g) => {
        const contribsYear = (g.contributions ?? [])
          .filter((c) => !c.sourceGoalId && parseDateLocal(c.date).getFullYear() === activeYear)
          .reduce((s, c) => s + c.amount, 0);
        const surplusReceivedYear = (g.contributions ?? [])
          .filter((c) => Boolean(c.sourceGoalId) && parseDateLocal(c.date).getFullYear() === activeYear)
          .reduce((s, c) => s + c.amount, 0);
        const spentCents = transactions
          .filter(
            (t) =>
              t.type === "expense" &&
              t.goalMeta?.goalId === g.id &&
              parseDateLocal(t.date).getFullYear() === activeYear,
          )
          .reduce((sum, t) => sum + Math.max(0, Math.round(t.goalMeta?.fundedCents ?? 0)), 0);
        return {
          goal: g,
          contribsYear,
          surplusReceivedYear,
          spentYear: fromCents(spentCents),
          lifecycle: getGoalLifecycleState(g),
        };
      }),
    [goals, transactions, activeYear]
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

  const exportCsv = useCallback(
    async (privacy?: ReportExportPrivacyOptions) => {
      const csv = buildAnnualSummaryCsv(monthly, totals, savingsRate, privacy);
      const filename = `resumen-${activeYear}.csv`;
      await deliverExportFile({
        filename,
        mimeType: "text/csv;charset=utf-8;",
        content: csv,
        title: `Resumen anual ${activeYear}`,
      });
      toast.success(`Exportado ${filename}`);
    },
    [monthly, totals, savingsRate, activeYear]
  );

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
