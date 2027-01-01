import { useEffect, useMemo, useState } from "react";
import { useFinanceData } from "@/hooks/useFinanceData";
import { useQuickTxModal } from "@/store/ui-quick-tx-store";
import {
  computeBalances,
  computeCreditCardStatement,
  computeTotalAvailableInGoals,
  fromCents,
  getBiweeklyDaysInMonth,
  getEffectiveExpenseCentsForMonth,
  getGoalLifecycleState,
  getGoalReleasedCentsForMonth,
  isFixedActiveInMonth,
  isInternalTransferTx,
  isIOweDebt,
  monthlyAmount,
  parseDateLocal,
  type Debt,
} from "@/lib/finance";

export interface DashboardHeroSummary {
  availableMoney: number;
  cash: number;
  debitBank: number;
  investmentsTotal: number;
  goalsSaved: number;
  creditDueThisCycle: number;
  nextCreditDueDate: Date | null;
  creditCardCount: number;
  totalCreditDebt: number;
  receivables: number;
  yoDeboLiabilities: number;
  netWorth: number;
  monthlyNetFlow: number;
}

export interface DashboardWealthBreakdown {
  cash: number;
  bank: number;
  liquidAssets: number;
  investmentsTotal: number;
  goalsSaved: number;
  receivables: number;
  totalAssets: number;
  liabilities: number;
  netWorth: number;
  monthlyNetFlow: number;
  percentChange: number;
}

export interface DashboardUpcomingCreditDue {
  accountId: string;
  name: string;
  amount: number;
  daysLeft: number;
  dueDate: Date;
  statementYearMonth: string;
}

function pendingDebtSum(debts: Debt[], endOfMonth: Date, iOwe: boolean): number {
  return debts
    .filter((d) => isIOweDebt(d) === iOwe)
    .reduce((sum, d) => {
      const debtDate = parseDateLocal(d.date);
      if (debtDate > endOfMonth) return sum;
      const paid = (d.payments || []).reduce((paidSum, p) => {
        const payDate = parseDateLocal(p.date);
        return payDate <= endOfMonth ? paidSum + p.amount : paidSum;
      }, 0);
      return sum + Math.max(0, d.amount - paid);
    }, 0);
}

export function useDashboardMetrics() {
  const {
    isInitialDataReady,
    fixedItems,
    transactions,
    accounts,
    goals,
    debts,
    activeYear,
    activeMonth,
    profile,
    ensureScheduledTransactions,
  } = useFinanceData();

  const { openQuickTx } = useQuickTxModal();
  const [hide, setHide] = useState(() => {
    try {
      return sessionStorage.getItem("fp_hide_balances") === "true";
    } catch {
      return false;
    }
  });

  const toggleHide = () => {
    setHide((prev) => {
      const next = !prev;
      try {
        sessionStorage.setItem("fp_hide_balances", String(next));
      } catch {
        /* ignore */
      }
      return next;
    });
  };

  useEffect(() => {
    try {
      ensureScheduledTransactions();
    } catch {
      /* ignore */
    }
  }, [ensureScheduledTransactions]);

  const monthStats = useMemo(() => {
    let income = 0;
    let expenseCents = 0;
    let saving = 0;
    const today = new Date();
    const isViewingCurrentMonth =
      today.getFullYear() === activeYear && today.getMonth() === activeMonth;
    const pad = (n: number) => String(n).padStart(2, "0");
    const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    const txYmd = (ds?: string) => {
      if (!ds) return "";
      const dd = parseDateLocal(ds);
      return ymd(dd);
    };

    for (const t of transactions) {
      if (isInternalTransferTx(t)) continue;
      if (t.type === "expense") {
        // MSI purchases contribute only their exact 1/N installment in the active month.
        expenseCents += getEffectiveExpenseCentsForMonth(t, activeYear, activeMonth);
        continue;
      }
      const d = parseDateLocal(t.date);
      if (d.getMonth() !== activeMonth || d.getFullYear() !== activeYear) continue;
      if (t.type === "income") {
        if (t.category !== "Meta") income += t.amount;
        else saving -= t.amount;
      } else if (t.type === "saving") {
        saving += t.amount;
      }
    }

    let expense = fromCents(expenseCents);

    const daysInMonth = new Date(activeYear, activeMonth + 1, 0).getDate();
    for (const i of fixedItems) {
      if (!isFixedActiveInMonth(i, activeYear, activeMonth)) continue;
      const start = parseDateLocal(i.startDate);
      const end = parseDateLocal(i.endDate);

      if (i.frequency === "weekly" && typeof i.payWeekDay === "number") {
        const lastDay = isViewingCurrentMonth ? Math.min(today.getDate(), daysInMonth) : daysInMonth;
        const startISO = ymd(start);
        const endISO = ymd(end);
        for (let d = 1; d <= lastDay; d++) {
          const dt = new Date(activeYear, activeMonth, d);
          const dtISO = ymd(dt);
          if (dtISO < startISO || dtISO > endISO) continue;
          if (dt.getDay() !== i.payWeekDay) continue;
          const occISO = dtISO;
          const already = transactions.some((t) => t.fixedId === i.id && txYmd(t.date) === occISO);
          if (already) continue;
          if (i.type === "income_fixed") income += i.amount;
          else if (i.type === "saving_fixed") saving += i.amount;
          else expense += i.amount;
        }
        continue;
      }

      if (i.frequency === "biweekly") {
        const biweeklyDays = getBiweeklyDaysInMonth(i.payDay, daysInMonth);
        const startISO = ymd(start);
        const endISO = ymd(end);
        for (const day of biweeklyDays) {
          if (isViewingCurrentMonth && day > today.getDate()) continue;
          const dt = new Date(activeYear, activeMonth, day);
          const dtISO = ymd(dt);
          if (dtISO < startISO || dtISO > endISO) continue;
          const already = transactions.some((t) => t.fixedId === i.id && txYmd(t.date) === dtISO);
          if (!already) {
            if (i.type === "income_fixed") income += i.amount;
            else if (i.type === "saving_fixed") saving += i.amount;
            else expense += i.amount;
          }
        }
        continue;
      }

      if (typeof i.payDay === "number") {
        const day = Math.min(i.payDay, daysInMonth);
        const dt = new Date(activeYear, activeMonth, day);
        const startISO = ymd(start);
        const endISO = ymd(end);
        const dtISO = ymd(dt);
        if (dtISO < startISO || dtISO > endISO) continue;
        if (isViewingCurrentMonth && day > today.getDate()) continue;
        const occISO = dtISO;
        const already = transactions.some((t) => {
          if (t.fixedId !== i.id) return false;
          if (txYmd(t.date) === occISO) return true;
          const td = parseDateLocal(t.date ?? "");
          return td.getFullYear() === activeYear && td.getMonth() === activeMonth;
        });
        if (!already) {
          if (i.type === "income_fixed") income += i.amount;
          else if (i.type === "saving_fixed") saving += i.amount;
          else expense += i.amount;
        }
        continue;
      }

      const hasTxForFixedThisMonth = transactions.some((t) => {
        const td = parseDateLocal(t.date ?? "");
        return t.fixedId === i.id && td.getFullYear() === activeYear && td.getMonth() === activeMonth;
      });
      if (hasTxForFixedThisMonth) continue;
      const m = monthlyAmount(i);
      if (i.type === "income_fixed") income += m;
      else if (i.type === "saving_fixed") saving += m;
      else expense += m;
    }

    const releasedFromGoals = fromCents(
      getGoalReleasedCentsForMonth(transactions, goals, activeYear, activeMonth),
    );
    saving -= releasedFromGoals;
    const net = income - expense - saving;
    const displaySaving = Math.max(0, saving);
    const savingRate = income > 0 ? Math.max(0, (displaySaving / income) * 100) : 0;

    const endOfMonth = new Date(activeYear, activeMonth + 1, 0, 23, 59, 59);
    let cumulativeNet = 0;

    for (const a of accounts) {
      cumulativeNet += a.initialBalance ?? 0;
    }

    for (const t of transactions) {
      if (parseDateLocal(t.date) <= endOfMonth) {
        if (isInternalTransferTx(t)) continue;
        if (t.type === "income") cumulativeNet += t.amount;
        else cumulativeNet -= t.amount;
      }
    }

    for (const d of debts) {
      const isYoDebo = isIOweDebt(d);
      if (parseDateLocal(d.date) <= endOfMonth) {
        if (!isYoDebo) cumulativeNet -= d.amount;
        else cumulativeNet += d.amount;
      }
      for (const p of d.payments || []) {
        if (parseDateLocal(p.date) <= endOfMonth) {
          if (isYoDebo) cumulativeNet -= p.amount;
          else cumulativeNet += p.amount;
        }
      }
    }

    if (accounts.length > 0) {
      const computed = computeBalances(accounts, transactions, debts, endOfMonth, goals);
      cumulativeNet = Object.values(computed).reduce((acc, b) => acc + b, 0);
    }

    return {
      income: Math.max(0, income),
      expense: Math.max(0, expense),
      saving: displaySaving,
      net,
      cumulativeNet,
      savingRate,
    };
  }, [fixedItems, transactions, debts, accounts, goals, activeMonth, activeYear]);

  const heroSummary = useMemo<DashboardHeroSummary>(() => {
    const endOfMonth = new Date(activeYear, activeMonth + 1, 0, 23, 59, 59);
    const balances = computeBalances(accounts, transactions, debts, endOfMonth, goals);
    const now = new Date();
    const isViewingCurrentMonth =
      now.getFullYear() === activeYear && now.getMonth() === activeMonth;
    const statementRefDate = isViewingCurrentMonth ? now : endOfMonth;

    let cash = 0;
    let debitBank = 0;
    let investmentsTotal = 0;
    let creditDueThisCycle = 0;
    let nextCreditDueDate: Date | null = null;
    let creditCardCount = 0;
    let totalCreditDebt = 0;

    for (const account of accounts) {
      const balance = balances[account.id] ?? account.initialBalance ?? 0;
      if (account.type === "cash") {
        cash += balance;
      } else if (account.type === "bank" || account.type === "other") {
        debitBank += balance;
      } else if (account.type === "investment") {
        investmentsTotal += balance;
      } else if (account.type === "credit_card") {
        creditCardCount += 1;
        const statement = computeCreditCardStatement(account, transactions, debts, statementRefDate);
        creditDueThisCycle += Math.max(0, statement.paymentToAvoidInterest);
        totalCreditDebt += Math.max(0, statement.totalUsed);
        if (statement.paymentToAvoidInterest > 0) {
          const dueDate = statement.window.paymentDueDate;
          if (!nextCreditDueDate || dueDate.getTime() < nextCreditDueDate.getTime()) {
            nextCreditDueDate = dueDate;
          }
        }
      }
    }

    const receivables = pendingDebtSum(debts, endOfMonth, false);
    const yoDeboLiabilities = pendingDebtSum(debts, endOfMonth, true);
    const availableMoney = cash + debitBank;
    const goalsSaved = computeTotalAvailableInGoals(goals, transactions, accounts);
    const netWorth =
      availableMoney +
      investmentsTotal +
      receivables -
      (totalCreditDebt + yoDeboLiabilities);

    return {
      availableMoney,
      cash,
      debitBank,
      investmentsTotal,
      goalsSaved,
      creditDueThisCycle,
      nextCreditDueDate,
      creditCardCount,
      totalCreditDebt,
      receivables,
      yoDeboLiabilities,
      netWorth,
      monthlyNetFlow: monthStats.net,
    };
  }, [accounts, transactions, debts, goals, activeYear, activeMonth, monthStats.net]);

  const hasInvestmentAccount = accounts.some((account) => account.type === "investment");

  const creditUpcoming = useMemo<DashboardUpcomingCreditDue[]>(() => {
    const now = new Date();
    const items: DashboardUpcomingCreditDue[] = [];
    for (const account of accounts) {
      if (account.type !== "credit_card" || !account.creditCard) continue;
      const statement = computeCreditCardStatement(account, transactions, debts, now);
      const daysLeft = statement.window.daysUntilDue;
      if (statement.paymentToAvoidInterest <= 0 || daysLeft < 0 || daysLeft > 14) continue;
      items.push({
        accountId: account.id,
        name: account.name,
        amount: statement.paymentToAvoidInterest,
        daysLeft,
        dueDate: statement.window.paymentDueDate,
        statementYearMonth: statement.window.statementYearMonth,
      });
    }
    return items.sort((a, b) => a.daysLeft - b.daysLeft);
  }, [accounts, transactions, debts]);

  const wealthBreakdown = useMemo<DashboardWealthBreakdown>(() => {
    const monthlyNetFlow = heroSummary.monthlyNetFlow;
    const prevNet = heroSummary.netWorth - monthlyNetFlow;
    const percentChange =
      prevNet !== 0
        ? (monthlyNetFlow / Math.abs(prevNet)) * 100
        : monthlyNetFlow > 0
        ? 100
        : monthlyNetFlow < 0
        ? -100
        : 0;

    return {
      cash: heroSummary.cash,
      bank: heroSummary.debitBank,
      liquidAssets: heroSummary.availableMoney,
      investmentsTotal: heroSummary.investmentsTotal,
      goalsSaved: heroSummary.goalsSaved,
      receivables: heroSummary.receivables,
      totalAssets: Math.max(
        0,
        heroSummary.availableMoney + heroSummary.investmentsTotal + heroSummary.receivables,
      ),
      liabilities: heroSummary.totalCreditDebt + heroSummary.yoDeboLiabilities,
      netWorth: heroSummary.netWorth,
      monthlyNetFlow,
      percentChange,
    };
  }, [heroSummary]);

  const upcoming = useMemo(() => {
    const today = new Date();
    const todayWeekday = today.getDay();
    const isCurrentMonth = today.getFullYear() === activeYear && today.getMonth() === activeMonth;
    if (!isCurrentMonth) return [];

    return fixedItems
      .filter(
        (i) =>
          isFixedActiveInMonth(i, activeYear, activeMonth) &&
          (typeof i.payDay === "number" || typeof i.payWeekDay === "number") &&
          i.type !== "income_fixed"
      )
      .map((i) => {
        let daysLeft = 999;
        if (i.frequency === "weekly" && typeof i.payWeekDay === "number") {
          daysLeft = (i.payWeekDay - todayWeekday + 7) % 7;
        } else if (i.frequency === "biweekly") {
          const daysInMonth = new Date(activeYear, activeMonth + 1, 0).getDate();
          const [firstHalfDay, secondHalfDay] = getBiweeklyDaysInMonth(i.payDay, daysInMonth);
          const biweeklyList = secondHalfDay !== undefined ? [firstHalfDay, secondHalfDay] : [firstHalfDay];
          const todayUTC = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
          const nextDayInMonth = biweeklyList.find((d) => d >= today.getDate());
          const target =
            nextDayInMonth !== undefined
              ? new Date(activeYear, activeMonth, nextDayInMonth)
              : new Date(activeYear, activeMonth + 1, firstHalfDay);
          const targetUTC = Date.UTC(target.getFullYear(), target.getMonth(), target.getDate());
          daysLeft = Math.max(0, Math.round((targetUTC - todayUTC) / 86400000));
        } else if (typeof i.payDay === "number") {
          const daysInMonth = new Date(activeYear, activeMonth + 1, 0).getDate();
          const targetDay = Math.min(i.payDay, daysInMonth);
          const todayUTC = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
          let target = new Date(activeYear, activeMonth, targetDay);
          let targetUTC = Date.UTC(target.getFullYear(), target.getMonth(), target.getDate());
          if (targetUTC < todayUTC) {
            target = new Date(activeYear, activeMonth + 1, targetDay);
            targetUTC = Date.UTC(target.getFullYear(), target.getMonth(), target.getDate());
          }
          daysLeft = Math.max(0, Math.round((targetUTC - todayUTC) / 86400000));
        } else if (typeof i.payWeekDay === "number") {
          daysLeft = (i.payWeekDay - todayWeekday + 7) % 7;
        }
        return { ...i, daysLeft };
      })
      .sort((a, b) => a.daysLeft - b.daysLeft)
      .slice(0, 4);
  }, [fixedItems, activeYear, activeMonth]);

  const recent = useMemo(() => {
    return transactions
      .filter((t) => {
        const d = parseDateLocal(t.date);
        return d.getMonth() === activeMonth && d.getFullYear() === activeYear;
      })
      .sort((a, b) => parseDateLocal(b.date).getTime() - parseDateLocal(a.date).getTime())
      .slice(0, 7);
  }, [transactions, activeMonth, activeYear]);

  const mainGoal =
    goals.find((g) => g.pinned) ??
    goals.find((g) => getGoalLifecycleState(g) !== "finalized") ??
    goals[0];
  const goalProgress = mainGoal
    ? mainGoal.target > 0
      ? Math.min(100, Math.round((mainGoal.saved / mainGoal.target) * 100))
      : 0
    : 0;

  const mask = (s: string) => (hide ? "••••••" : s);
  const trend: "up" | "down" | "flat" =
    heroSummary.monthlyNetFlow > 0 ? "up" : heroSummary.monthlyNetFlow < 0 ? "down" : "flat";
  const formattedPercent =
    Math.abs(wealthBreakdown.percentChange) < 0.05
      ? "0.0"
      : Math.abs(wealthBreakdown.percentChange).toFixed(1);

  return {
    isInitialDataReady,
    activeYear,
    activeMonth,
    profile,
    openQuickTx,
    hide,
    toggleHide,
    mask,
    monthStats,
    heroSummary,
    hasInvestmentAccount,
    creditUpcoming,
    wealthBreakdown,
    upcoming,
    recent,
    mainGoal,
    goalProgress,
    trend,
    formattedPercent,
  };
}
