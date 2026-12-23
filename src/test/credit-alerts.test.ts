import { describe, it, expect, beforeEach, vi } from "vitest";
import {
  DEFAULT_NOTIFICATION_PREFS,
  type Account,
  type Debt,
  type Transaction,
} from "@/lib/finance";
import {
  clearDeliveredNotificationsLog,
  computeCreditCardNotifications,
  scheduleAllNotifications,
} from "@/lib/notifications";
import { computeCreditCardStatement } from "@/lib/finance";
import { Capacitor } from "@capacitor/core";
import { LocalNotifications } from "@capacitor/local-notifications";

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

const NOW = new Date(2026, 9, 15, 10, 0, 0); // 15 Oct 2026 (due in 5 days for cutDay 5 / dueDay 20)

function makeCard(overrides: Partial<Account> = {}): Account {
  return {
    id: "card-1",
    name: "Visa Oro",
    type: "credit_card",
    initialBalance: 0,
    creditCard: { creditLimit: 50000, cutDay: 5, dueDay: 20 },
    ...overrides,
  };
}

function makeMsiExpense(overrides: Partial<Transaction> = {}): Transaction {
  return {
    id: "tx-msi",
    type: "expense",
    concept: "Laptop",
    category: "Tecnología",
    amount: 12000,
    date: "2026-10-01",
    accountId: "card-1",
    installments: {
      months: 12,
      totalAmount: 12000,
      firstBillingMonth: "2026-10",
    },
    ...overrides,
  };
}

const enabledPrefs = {
  ...DEFAULT_NOTIFICATION_PREFS,
  enabled: true,
  localEnabled: true,
  inAppToastEnabled: true,
  creditCardReminders: true,
  creditCardUpcomingDays: [5, 2, 0],
};

describe("CP-05 — Recordatorios locales de fecha límite de tarjetas", () => {
  beforeEach(() => {
    localStorage.clear();
    clearDeliveredNotificationsLog();
    vi.clearAllMocks();
    vi.mocked(Capacitor.isNativePlatform).mockReturnValue(false);
    vi.mocked(LocalNotifications.getPending).mockResolvedValue({ notifications: [] });
  });

  it("emite alerta de pago al corte a 5 días con url, dedupeKey y monto sanitizado", () => {
    const card = makeCard();
    const tx = makeMsiExpense();
    const statement = computeCreditCardStatement(card, [tx], [], NOW);
    expect(statement.paymentToAvoidInterest).toBe(1000);
    expect(statement.window.daysUntilDue).toBe(5);

    const list = computeCreditCardNotifications([card], [tx], [], enabledPrefs, NOW);
    expect(list).toHaveLength(3);
    expect(list.map((a) => a.dedupeKey)).toEqual([
      "credit_card_due_card-1_2026-10_5",
      "credit_card_due_card-1_2026-10_2",
      "credit_card_due_card-1_2026-10_0",
    ]);
    const [alert] = list;
    expect(alert.type).toBe("credit_card_due");
    expect(alert.entityId).toBe("card-1");
    expect(alert.url).toBe("/cuentas?grupo=credit");
    expect(alert.dedupeKey).toBe("credit_card_due_card-1_2026-10_5");
    expect(alert.body).toContain("$***");
    expect(alert.body).not.toContain("1,000");
    expect(alert.payload?.paymentToAvoidInterest).toBeUndefined();
    expect(alert.title).toContain("Visa Oro");
  });

  it("muestra el monto exacto cuando hideAmountsInNotifications es false", () => {
    const card = makeCard();
    const tx = makeMsiExpense();
    const list = computeCreditCardNotifications(
      [card],
      [tx],
      [],
      { ...enabledPrefs, hideAmountsInNotifications: false },
      NOW,
    );
    expect(list).toHaveLength(3);
    expect(list[0].body).toContain("$1,000");
    expect(list[0].payload?.paymentToAvoidInterest).toBe(1000);
  });

  it("respeta creditCardReminders=false y enabled=false", () => {
    const card = makeCard();
    const tx = makeMsiExpense();
    expect(
      computeCreditCardNotifications(
        [card],
        [tx],
        [],
        { ...enabledPrefs, creditCardReminders: false },
        NOW,
      ),
    ).toEqual([]);
    expect(
      computeCreditCardNotifications(
        [card],
        [tx],
        [],
        { ...enabledPrefs, enabled: false },
        NOW,
      ),
    ).toEqual([]);
  });

  it("no emite alerta cuando el pago al corte ya fue cubierto o no hay deuda", () => {
    const card = makeCard();
    const tx = makeMsiExpense();
    const payment: Transaction = {
      id: "pay-1",
      type: "transfer",
      concept: "Pago tarjeta",
      category: "Pago de tarjeta",
      amount: 1000,
      date: "2026-10-10",
      accountId: "bank-1",
      transferToAccountId: "card-1",
    };

    const withPayment = computeCreditCardNotifications([card], [tx, payment], [], enabledPrefs, NOW);
    expect(withPayment).toEqual([]);

    const paidCard = makeCard({ id: "card-zero", initialBalance: 0 });
    expect(computeCreditCardNotifications([paidCard], [], [], enabledPrefs, NOW)).toEqual([]);
  });

  it("ignora cuentas que no son tarjeta de crédito o sin metadatos configurados", () => {
    const bank: Account = { id: "bank-1", name: "Nómina", type: "bank", initialBalance: 5000 };
    const unconfigured: Account = { id: "card-raw", name: "Sin config", type: "credit_card", initialBalance: -500 };
    expect(
      computeCreditCardNotifications([bank, unconfigured], [], [], enabledPrefs, NOW),
    ).toEqual([]);
  });

  it("programa alerta el mismo día (daysBefore=0) y otra a 2 días según la ventana", () => {
    const card = makeCard();
    const tx = makeMsiExpense();

    const dueToday = new Date(2026, 9, 20, 10, 0, 0);
    const todayList = computeCreditCardNotifications([card], [tx], [], enabledPrefs, dueToday);
    expect(todayList).toHaveLength(1);
    expect(todayList[0].dedupeKey).toBe("credit_card_due_card-1_2026-10_0");
    expect(todayList[0].body).toContain("vence hoy");

    const inTwoDays = new Date(2026, 9, 18, 10, 0, 0);
    const twoDayList = computeCreditCardNotifications([card], [tx], [], enabledPrefs, inTwoDays);
    expect(twoDayList).toHaveLength(2);
    expect(twoDayList.map((a) => a.dedupeKey)).toEqual([
      "credit_card_due_card-1_2026-10_2",
      "credit_card_due_card-1_2026-10_0",
    ]);
    expect(twoDayList[0].body).toContain("en 2 días");
  });

  it("cuando el pago está vencido emite una alerta diaria con dedupe distinto por día", () => {
    const card = makeCard();
    const tx = makeMsiExpense();
    const day1 = new Date(2026, 9, 21, 10, 0, 0);
    const day2 = new Date(2026, 9, 22, 10, 0, 0);

    const listDay1 = computeCreditCardNotifications([card], [tx], [], enabledPrefs, day1);
    expect(listDay1).toHaveLength(1);
    expect(listDay1[0].payload?.daysUntilDue).toBe(-1);
    expect(listDay1[0].body).toContain("venció");

    const listDay2 = computeCreditCardNotifications([card], [tx], [], enabledPrefs, day2);
    expect(listDay2).toHaveLength(1);
    expect(listDay1[0].dedupeKey).not.toBe(listDay2[0].dedupeKey);
    expect(listDay1[0].dedupeKey).toContain("2026-10-21");
    expect(listDay2[0].dedupeKey).toContain("2026-10-22");
  });

  it("scheduleAllNotifications incluye alertas de tarjeta cuando recibe accounts", async () => {
    const card = makeCard();
    const tx = makeMsiExpense();
    const debts: Debt[] = [];
    const scheduled = await scheduleAllNotifications(
      [],
      [],
      enabledPrefs,
      [tx],
      NOW,
      [],
      [card.id],
      [card],
      debts,
    );
    expect(scheduled).toHaveLength(3);
    expect(scheduled[0].type).toBe("credit_card_due");
    expect(scheduled[0].dedupeKey).toBe("credit_card_due_card-1_2026-10_5");
  });
});
