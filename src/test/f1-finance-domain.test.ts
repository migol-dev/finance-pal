import { describe, it, expect } from "vitest";
import {
  monthlyAmount,
  isFixedActiveInMonth,
  buildScheduledTxId,
  paceForGoal,
  expectedGoalAt,
  actualGoalAt,
  statusForGoal,
  getUpcomingOccurrencesForFixedItem,
  cashTotalFromDenominations,
  isIOweDebt,
  formatChangeLogLabel,
  getCategoriesMap,
  iconIdFor,
  iconFor,
  type FixedItem,
  type Goal,
  type Debt,
} from "@/lib/finance";

describe("F1 Characterization — lib/finance domain", () => {
  it("monthlyAmount normalizes all fixed frequencies", () => {
    const base: FixedItem = {
      id: "f1",
      type: "expense_fixed",
      category: "Hogar",
      concept: "Renta",
      amount: 1200,
      frequency: "monthly",
      startDate: "2026-01-01",
      endDate: "2026-12-31",
      priority: "high",
      active: true,
    };

    expect(monthlyAmount({ ...base, active: false })).toBe(0);
    expect(monthlyAmount(base)).toBe(1200);
    expect(monthlyAmount({ ...base, frequency: "biweekly" })).toBe(2400);
    expect(monthlyAmount({ ...base, frequency: "weekly" })).toBeCloseTo(1200 * 4.345);
    expect(monthlyAmount({ ...base, frequency: "yearly" })).toBe(100);
    expect(monthlyAmount({ ...base, frequency: "bimonthly" })).toBe(600);
    expect(monthlyAmount({ ...base, frequency: "quarterly" })).toBe(400);
    expect(monthlyAmount({ ...base, frequency: "fourmonthly" })).toBe(300);
    expect(monthlyAmount({ ...base, frequency: "biannual" })).toBe(200);
    expect(monthlyAmount({ ...base, frequency: "one_time" })).toBe(0);
  });

  it("isFixedActiveInMonth respects date window and periodic cadences", () => {
    const quarterly: FixedItem = {
      id: "fq",
      type: "expense_fixed",
      category: "Servicios",
      concept: "Agua",
      amount: 300,
      frequency: "quarterly",
      startDate: "2026-01-05",
      endDate: "2026-12-20",
      priority: "medium",
      active: true,
    };
    expect(isFixedActiveInMonth(quarterly, 2026, 0)).toBe(true);
    expect(isFixedActiveInMonth(quarterly, 2026, 1)).toBe(false);
    expect(isFixedActiveInMonth(quarterly, 2026, 3)).toBe(true);
    expect(isFixedActiveInMonth(quarterly, 2025, 11)).toBe(false);

    const yearly: FixedItem = { ...quarterly, frequency: "yearly" };
    expect(isFixedActiveInMonth(yearly, 2026, 0)).toBe(true);
    expect(isFixedActiveInMonth(yearly, 2026, 5)).toBe(false);
  });

  it("buildScheduledTxId returns deterministic UUID v4 per fixedId and date", () => {
    const a = buildScheduledTxId("fixed-1", "2026-10-15");
    const b = buildScheduledTxId("fixed-1", "2026-10-15");
    const c = buildScheduledTxId("fixed-1", "2026-10-16");
    expect(a).toBe(b);
    expect(a).not.toBe(c);
    expect(a).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });

  it("goal pace, expected/actual progress, and statusForGoal behave consistently", () => {
    const now = new Date("2026-07-01T12:00:00.000Z");
    const goal: Goal = {
      id: "g1",
      name: "Fondo",
      target: 10000,
      saved: 6000,
      emoji: "",
      color: "emerald",
      deadline: "2026-12-31T12:00:00.000Z",
      createdAt: "2026-01-01T12:00:00.000Z",
      contributions: [{ id: "c1", date: "2026-04-01T12:00:00.000Z", amount: 6000 }],
    };

    const pace = paceForGoal(goal, now);
    expect(pace).not.toBeNull();
    expect(pace?.remaining).toBe(4000);
    expect(pace?.overdue).toBe(false);
    expect(expectedGoalAt(goal, now)).toBeGreaterThan(4000);
    expect(actualGoalAt(goal, now)).toBe(6000);
    expect(statusForGoal(goal, 2, now)?.kind).toBe("ahead");

    const doneGoal: Goal = { ...goal, saved: 10000 };
    expect(statusForGoal(doneGoal, 2, now)?.kind).toBe("done");
    expect(paceForGoal({ ...goal, deadline: undefined }, now)).toBeNull();
  });

  it("getUpcomingOccurrencesForFixedItem computes upcoming due dates", () => {
    const fixed: FixedItem = {
      id: "f-up",
      type: "expense_fixed",
      category: "Servicios",
      concept: "Internet",
      amount: 500,
      frequency: "monthly",
      payDay: 15,
      startDate: "2026-01-01",
      endDate: "2026-12-31",
      priority: "high",
      active: true,
    };
    const now = new Date("2026-10-10T10:00:00.000Z");
    const occs = getUpcomingOccurrencesForFixedItem(fixed, [], now, 2);
    expect(occs.length).toBe(2);
    expect(occs[0].dueISO).toBe("2026-10-15");
    expect(occs[0].alreadyRecorded).toBe(false);
  });

  it("cashTotalFromDenominations, isIOweDebt, formatChangeLogLabel, and icon helpers", () => {
    expect(cashTotalFromDenominations([{ value: 500, count: 2 }, { value: 20, count: 3 }])).toBe(1060);
    const owe: Debt = { id: "d1", person: "Ana", concept: "Libro", amount: 100, date: "2026-01-01", type: "yo_debo", payments: [] };
    const owed: Debt = { id: "d2", person: "Luis", concept: "Cena", amount: 200, date: "2026-01-01", type: "me_deben", payments: [] };
    expect(isIOweDebt(owe)).toBe(true);
    expect(isIOweDebt(owed)).toBe(false);
    expect(formatChangeLogLabel('Agregó gasto "Traspaso BBVA"')).toBe('Agregó traspaso "Traspaso BBVA"');

    const map = getCategoriesMap([{ id: "c1", name: "Mascotas", emoji: "*", createdAt: "2026-01-01" }]);
    expect(map["Mascotas"]).toBe("*");
    expect(iconIdFor("Alimentación")).toBeTruthy();
    expect(iconFor({ category: "Alimentación" }).kind).toBe("icon");
  });
});
