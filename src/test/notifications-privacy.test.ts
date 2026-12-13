import { describe, it, expect } from "vitest";
import {
  DEFAULT_NOTIFICATION_PREFS,
  type FixedItem,
  type Goal,
} from "@/lib/finance";
import {
  computeFixedItemNotifications,
  computeGoalNotifications,
} from "@/lib/notifications";

describe("F2.5 — Private notification defaults & payload stripping", () => {
  it("DEFAULT_NOTIFICATION_PREFS activa hideAmountsInNotifications por defecto", () => {
    expect(DEFAULT_NOTIFICATION_PREFS.hideAmountsInNotifications).toBe(true);
  });

  it("oculta montos en cuerpo y omite deficit/perDay del payload con preferencias por defecto", () => {
    const start = new Date("2026-01-01T00:00:00Z");
    const mid = new Date("2026-01-16T10:00:00");
    const deadline = new Date("2026-01-31T23:59:59Z");

    const behindGoal: Goal = {
      id: "goal-priv-1",
      name: "Fondo Emergencia",
      target: 10000,
      saved: 2000,
      emoji: "",
      color: "#10b981",
      createdAt: start.toISOString(),
      deadline: deadline.toISOString().slice(0, 10),
    };

    const goalNotifs = computeGoalNotifications(
      behindGoal,
      {
        ...DEFAULT_NOTIFICATION_PREFS,
        goalDeadlineReminders: false,
        behindPaceAlert: true,
        behindPaceTolerancePct: 2,
      },
      mid,
    );

    expect(goalNotifs.length).toBeGreaterThan(0);
    const paceNotif = goalNotifs.find((n) => n.type === "goal_behind_pace");
    expect(paceNotif).toBeDefined();
    expect(paceNotif?.body).not.toMatch(/\$[\d,]+/);
    expect(paceNotif?.payload?.deficit).toBeUndefined();
    expect(paceNotif?.payload?.perDay).toBeUndefined();

    const fixedItem: FixedItem = {
      id: "fixed-priv-1",
      type: "expense_fixed",
      category: "Servicios",
      concept: "Renta",
      amount: 12500,
      frequency: "monthly",
      startDate: "2026-01-01",
      endDate: "2028-12-31",
      priority: "high",
      payDay: 18,
      active: true,
    };

    const fixedNotifs = computeFixedItemNotifications(
      fixedItem,
      DEFAULT_NOTIFICATION_PREFS,
      [],
      new Date("2026-01-17T08:00:00"),
    );

    expect(fixedNotifs.length).toBeGreaterThan(0);
    for (const notif of fixedNotifs) {
      expect(notif.body).not.toContain("$12,500");
      expect(notif.body).not.toContain("12,500");
    }
  });

  it("permite mostrar montos y payload numerico cuando hideAmountsInNotifications es false", () => {
    const start = new Date("2026-01-01T00:00:00Z");
    const mid = new Date("2026-01-16T10:00:00");
    const deadline = new Date("2026-01-31T23:59:59Z");

    const behindGoal: Goal = {
      id: "goal-priv-2",
      name: "Laptop",
      target: 10000,
      saved: 2000,
      emoji: "",
      color: "#10b981",
      createdAt: start.toISOString(),
      deadline: deadline.toISOString().slice(0, 10),
    };

    const goalNotifs = computeGoalNotifications(
      behindGoal,
      {
        ...DEFAULT_NOTIFICATION_PREFS,
        goalDeadlineReminders: false,
        behindPaceAlert: true,
        behindPaceTolerancePct: 2,
        hideAmountsInNotifications: false,
      },
      mid,
    );

    const paceNotif = goalNotifs.find((n) => n.type === "goal_behind_pace");
    expect(paceNotif?.body).toMatch(/\$/);
    expect(typeof paceNotif?.payload?.deficit).toBe("number");
    expect(typeof paceNotif?.payload?.perDay).toBe("number");
  });
});
