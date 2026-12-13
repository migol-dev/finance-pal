import { describe, it, expect } from "vitest";
import type { NotificationPreferences, Transaction } from "@/lib/finance/types";
import { DEFAULT_NOTIFICATION_PREFS } from "@/lib/finance/constants";
import {
  computeAllBudgetProgress,
  computeBudgetNotifications,
  computeBudgetProgress,
  computeCategorySpentForMonth,
  evaluateBudgetStatus,
  normalizeAlertThresholds,
  projectEndOfMonthSpend,
  type Budget,
} from "../index";

function makeBudget(overrides: Partial<Budget> = {}): Budget {
  return {
    id: "11111111-1111-4111-8111-111111111111",
    category: "Alimentación",
    amount: 3000,
    period: "monthly",
    alertThresholds: [80, 100],
    archived: false,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

function makeTx(overrides: Partial<Transaction> = {}): Transaction {
  return {
    id: "tx-1",
    type: "expense",
    category: "Alimentación",
    concept: "Supermercado",
    amount: 500,
    date: "2026-02-15",
    ...overrides,
  };
}

describe("F3.1 — Pure Budgets Domain", () => {
  it("normalizes and evaluates alert thresholds accurately", () => {
    expect(normalizeAlertThresholds()).toEqual([80, 100]);
    expect(normalizeAlertThresholds([100, 75, 75, -5, 900])).toEqual([75, 100]);

    expect(evaluateBudgetStatus(79.9, [80, 100])).toEqual({
      status: "ok",
      crossedThreshold: undefined,
    });
    expect(evaluateBudgetStatus(80, [80, 100])).toEqual({
      status: "warning",
      crossedThreshold: 80,
    });
    expect(evaluateBudgetStatus(100, [80, 100])).toEqual({
      status: "exceeded",
      crossedThreshold: 100,
    });
    expect(evaluateBudgetStatus(125, [70, 90])).toEqual({
      status: "exceeded",
      crossedThreshold: 90,
    });
  });

  it("handles month boundaries (including leap Feb) with local date parsing and excludes transfers/savings/income", () => {
    const txs: Transaction[] = [
      // Included in Feb 2024
      makeTx({ id: "feb-start", date: "2024-02-01", amount: 100.1 }),
      makeTx({ id: "feb-leap", date: "2024-02-29", amount: 200.2 }),
      makeTx({ id: "case-match", date: "2024-02-10", category: "  alimentación ", amount: 0.3 }),
      // Excluded: different month
      makeTx({ id: "jan-end", date: "2024-01-31", amount: 999 }),
      makeTx({ id: "mar-start", date: "2024-03-01", amount: 999 }),
      // Excluded: transfers, savings, income, and transferToAccountId
      makeTx({ id: "tr-1", type: "transfer", amount: 800 }),
      makeTx({ id: "tr-legacy", type: "expense", transferToAccountId: "acc-2", amount: 450 }),
      makeTx({ id: "sav-1", type: "saving", amount: 300 }),
      makeTx({ id: "inc-1", type: "income", amount: 1500 }),
    ];

    const spent = computeCategorySpentForMonth(
      txs,
      "Alimentación",
      2024,
      1, // February (0-indexed)
      ["acc-1", "acc-2"],
    );

    // Integer-cent addition: 100.10 + 200.20 + 0.30 = 300.60 exactly
    expect(spent).toBe(300.6);
  });

  it("projects end-of-month spend only for the active current month", () => {
    const now = new Date(2026, 2, 15, 12, 0, 0); // March 15, 2026 (31 days)
    expect(projectEndOfMonthSpend(150000, 2026, 2, now)).toBe(3100);
    expect(projectEndOfMonthSpend(150000, 2026, 1, now)).toBeUndefined();
    expect(projectEndOfMonthSpend(0, 2026, 2, now)).toBeUndefined();
  });

  it("computes progress, orphan category flag, and sorts exceeded -> warning -> ok", () => {
    const now = new Date(2026, 2, 15, 12, 0, 0);
    const budgets = [
      makeBudget({ id: "ok", category: "Salud", amount: 1000 }),
      makeBudget({ id: "warn", category: "Transporte", amount: 1000 }),
      makeBudget({ id: "over", category: "Categoría Antigua", amount: 500 }),
      makeBudget({ id: "arch", category: "Ocio", amount: 500, archived: true }),
    ];
    const txs = [
      makeTx({ id: "1", category: "Salud", amount: 200, date: "2026-03-05" }),
      makeTx({ id: "2", category: "Transporte", amount: 850, date: "2026-03-08" }),
      makeTx({ id: "3", category: "Categoría Antigua", amount: 650, date: "2026-03-09" }),
      makeTx({ id: "4", category: "Ocio", amount: 400, date: "2026-03-10" }),
    ];

    const progressList = computeAllBudgetProgress(budgets, txs, {
      year: 2026,
      month: 2,
      now,
      knownCategories: ["Salud", "Transporte", "Ocio"],
    });

    expect(progressList.map((p) => p.budget.id)).toEqual(["over", "warn", "ok"]);
    expect(progressList[0].status).toBe("exceeded");
    expect(progressList[0].remaining).toBe(-150);
    expect(progressList[0].isOrphanCategory).toBe(true);
    expect(progressList[1].status).toBe("warning");
    expect(progressList[1].isOrphanCategory).toBe(false);

    const exact = computeBudgetProgress(budgets[1], txs, { year: 2026, month: 2, now });
    expect(exact.pct).toBe(85);
    expect(exact.projectedEom).toBeGreaterThan(850);
  });

  it("emits private monthly threshold alerts with dedupeKey and zero monetary amounts", () => {
    const now = new Date(2026, 4, 10, 9, 0, 0);
    const budgets = [
      makeBudget({ id: "b-warn", category: "Comida", amount: 1000 }),
      makeBudget({ id: "b-over", category: "Renta", amount: 2000 }),
    ];
    const txs = [
      makeTx({ id: "t1", category: "Comida", amount: 820, date: "2026-05-05" }),
      makeTx({ id: "t2", category: "Renta", amount: 2150, date: "2026-05-06" }),
    ];

    const alerts = computeBudgetNotifications(budgets, txs, DEFAULT_NOTIFICATION_PREFS, now);
    expect(alerts).toHaveLength(2);

    expect(alerts[0]).toMatchObject({
      type: "budget_threshold_warning",
      dedupeKey: "budget:b-warn:2026-05:80",
      payload: {
        budgetId: "b-warn",
        category: "Comida",
        threshold: 80,
        pct: 82,
        monthKey: "2026-05",
      },
    });
    expect(alerts[0].body).not.toMatch(/\$|820|1,000/);

    expect(alerts[1]).toMatchObject({
      type: "budget_threshold_exceeded",
      dedupeKey: "budget:b-over:2026-05:100",
    });
    expect(alerts[1].body).not.toMatch(/\$|2,150|2,000/);

    const mutedPrefs: Partial<NotificationPreferences> = {
      ...DEFAULT_NOTIFICATION_PREFS,
      budgetAlertsEnabled: false,
    };
    expect(computeBudgetNotifications(budgets, txs, mutedPrefs, now)).toEqual([]);
  });
});
