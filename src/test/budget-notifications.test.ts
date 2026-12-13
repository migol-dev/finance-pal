import { describe, it, expect, beforeEach, vi } from "vitest";
import { Capacitor } from "@capacitor/core";
import { LocalNotifications } from "@capacitor/local-notifications";
import {
  scheduleAllNotifications,
  DEFAULT_NOTIFICATION_PREFS,
} from "@/lib/notifications";
import { sanitizeNotificationPrefs } from "@/lib/sanitizers";
import type { Budget } from "@/lib/budgets";
import type { Account, Transaction } from "@/lib/finance";

vi.mock("@capacitor/core", () => ({
  Capacitor: { isNativePlatform: vi.fn(() => false) },
}));

vi.mock("@capacitor/local-notifications", () => ({
  LocalNotifications: {
    checkPermissions: vi.fn(async () => ({ display: "granted" })),
    requestPermissions: vi.fn(async () => ({ display: "granted" })),
    getPending: vi.fn(async () => ({ notifications: [] })),
    cancel: vi.fn(async () => {}),
    schedule: vi.fn(async () => {}),
    createChannel: vi.fn(async () => {}),
    addListener: vi.fn(async () => ({ remove: async () => {} })),
  },
}));

vi.mock("@capacitor/push-notifications", () => ({
  PushNotifications: {
    checkPermissions: vi.fn(async () => ({ receive: "prompt" })),
    requestPermissions: vi.fn(async () => ({ receive: "prompt" })),
    register: vi.fn(async () => {}),
    addListener: vi.fn(async () => ({ remove: async () => {} })),
  },
}));

function makeBudget(id: string, category: string, amount: number, archived = false): Budget {
  return {
    id,
    category,
    amount,
    period: "monthly",
    alertThresholds: [80, 100],
    archived,
    createdAt: "2026-10-01T00:00:00Z",
    updatedAt: "2026-10-01T00:00:00Z",
  };
}

function makeExpense(id: string, category: string, amount: number): Transaction {
  return {
    id,
    type: "expense",
    concept: "Gasto prueba",
    category,
    amount,
    date: "2026-10-15",
    accountId: "acc-1",
  };
}

describe("F3.7 — Budget threshold notifications & privacy", () => {
  const now = new Date(2026, 9, 15, 9, 0, 0);
  const accounts: Account[] = [{ id: "acc-1", name: "BBVA", type: "bank", initialBalance: 5000 }];

  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
    vi.mocked(Capacitor.isNativePlatform).mockReturnValue(false);
    vi.mocked(LocalNotifications.getPending).mockResolvedValue({ notifications: [] });
  });

  it("emite alertas warning y exceeded con dedupe mensual y sin exponer montos", async () => {
    const budgets = [
      makeBudget("b-food", "Alimentación", 1000),
      makeBudget("b-ride", "Transporte", 500),
      makeBudget("b-arch", "Viajes", 300, true),
    ];
    const txs = [
      makeExpense("tx-1", "Alimentación", 850), // 85% -> warning 80
      makeExpense("tx-2", "Transporte", 600),   // 120% -> exceeded 100
      makeExpense("tx-3", "Viajes", 400),       // archived -> ignored
    ];

    const list = await scheduleAllNotifications(
      [],
      [],
      { ...DEFAULT_NOTIFICATION_PREFS, enabled: true, localEnabled: true, budgetAlertsEnabled: true },
      txs,
      now,
      budgets,
      accounts.map((a) => a.id),
    );

    expect(list).toHaveLength(2);
    const warn = list.find((n) => n.entityId === "b-food")!;
    const exc = list.find((n) => n.entityId === "b-ride")!;

    expect(warn.type).toBe("budget_threshold_warning");
    expect(warn.dedupeKey).toBe("budget:b-food:2026-10:80");
    expect(exc.type).toBe("budget_threshold_exceeded");
    expect(exc.dedupeKey).toBe("budget:b-ride:2026-10:100");

    // Lockscreen privacy: zero dollar amounts or currency strings anywhere
    for (const n of [warn, exc]) {
      const serialized = JSON.stringify({ title: n.title, body: n.body, payload: n.payload });
      expect(serialized).not.toMatch(/\$|MXN|1000|850|600|500/);
    }
  });

  it("omite alertas de presupuestos cuando budgetAlertsEnabled es false", async () => {
    const budgets = [makeBudget("b-food", "Alimentación", 1000)];
    const txs = [makeExpense("tx-1", "Alimentación", 950)];

    const list = await scheduleAllNotifications(
      [],
      [],
      { ...DEFAULT_NOTIFICATION_PREFS, enabled: true, localEnabled: true, budgetAlertsEnabled: false },
      txs,
      now,
      budgets,
    );

    expect(list).toHaveLength(0);
  });

  it("sanitizeNotificationPrefs preserva budgetAlertsEnabled y hace default a true", () => {
    expect(sanitizeNotificationPrefs({}).budgetAlertsEnabled).toBe(true);
    expect(sanitizeNotificationPrefs({ budgetAlertsEnabled: false }).budgetAlertsEnabled).toBe(false);
  });
});
