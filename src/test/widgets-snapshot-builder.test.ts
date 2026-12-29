import { describe, expect, it } from "vitest";
import { buildWidgetDomainSnapshot } from "@/lib/widgets";
import type { Account, Budget, FixedItem, Goal, Transaction } from "@/lib/finance";

const NOW = new Date("2026-12-15T12:00:00");

function makeAccounts(): Account[] {
  return [
    {
      id: "cash-1",
      name: "Efectivo",
      type: "cash",
      initialBalance: 0,
      denominations: [
        { value: 500, count: 3, kind: "bill" },
        { value: 100, count: 2, kind: "bill" },
      ],
    },
    {
      id: "bank-1",
      name: "BBVA Débito",
      type: "bank",
      initialBalance: 10000,
      clabe: "012180001234567890",
      bank: "BBVA",
      holderName: "Juan Perez",
    },
    {
      id: "inv-1",
      name: "Cajita Nu",
      type: "investment",
      initialBalance: 40000,
      investment: {
        annualRatePct: 12.5,
        liquidity: "instant",
        compounding: "daily",
        lastYieldCreditedAt: "2026-12-01T12:00:00.000Z",
      },
    },
    {
      id: "cc-1",
      name: "Nu Crédito",
      type: "credit_card",
      initialBalance: 0,
      creditCard: {
        creditLimit: 30000,
        cutDay: 10,
        dueDay: 28,
        last4: "4821",
      },
    },
  ];
}

describe("buildWidgetDomainSnapshot", () => {
  it("enforces Zero Double Counting invariant and strips sensitive PII", () => {
    const accounts = makeAccounts();
    const transactions: Transaction[] = [
      {
        id: "tx-msi",
        type: "expense",
        category: "Tecnología",
        concept: "Monitor LG",
        amount: 12000,
        date: "2026-12-05T12:00:00.000Z",
        accountId: "cc-1",
        paymentMethod: "card",
        note: "Secreto bancario privado",
        receipt: "data:image/png;base64,ABC",
        installments: {
          months: 12,
          totalAmount: 12000,
          firstBillingMonth: "2026-12",
        },
      },
      {
        id: "tx-food",
        type: "expense",
        category: "Alimentación",
        concept: "Café",
        amount: 100,
        date: "2026-12-15T09:00:00.000Z",
        accountId: "bank-1",
        paymentMethod: "card",
      },
      {
        id: "tx-inc",
        type: "income",
        category: "Trabajo / Sueldo",
        concept: "Nómina",
        amount: 5000,
        date: "2026-12-01T09:00:00.000Z",
        accountId: "bank-1",
        paymentMethod: "transfer",
      },
    ];
    const goals: Goal[] = [
      {
        id: "goal-1",
        name: "Viaje a Japón",
        target: 50000,
        saved: 20000,
        emoji: "✈️",
        color: "#1F7A5B",
        deadline: "2027-12-15",
      },
    ];
    const budgets: Budget[] = [
      {
        id: "bud-tech",
        category: "Tecnología",
        amount: 2000,
        period: "monthly",
        alertThresholds: [80, 100],
        archived: false,
        createdAt: "2026-12-01T00:00:00.000Z",
        updatedAt: "2026-12-01T00:00:00.000Z",
      },
      {
        id: "bud-food",
        category: "Alimentación",
        amount: 3000,
        period: "monthly",
        alertThresholds: [80, 100],
        archived: false,
        createdAt: "2026-12-01T00:00:00.000Z",
        updatedAt: "2026-12-01T00:00:00.000Z",
      },
    ];
    const fixedItems: FixedItem[] = [
      {
        id: "fix-1",
        type: "expense_fixed",
        category: "Hogar",
        concept: "Renta",
        amount: 7500,
        frequency: "monthly",
        active: true,
        startDate: "2026-01-01",
        endDate: "2027-12-31",
        priority: "high",
        payDay: 20,
        accountId: "bank-1",
      },
    ];

    const snap = buildWidgetDomainSnapshot({
      accounts,
      transactions,
      fixedItems,
      goals,
      debts: [],
      budgets,
      currency: "MXN",
      appTheme: "light",
      appAccent: "emerald",
      now: NOW,
    });

    // Cash = 1700 (3*500 + 2*100), Bank = 10000 + 5000 - 100 = 14900 -> 16600.00
    // Must NEVER include investments (40000), goals (20000), or subtract credit card debt (12000)
    expect(snap.hero.cashCents).toBe(170000);
    expect(snap.hero.debitBankCents).toBe(1490000);
    expect(snap.hero.availableMoneyCents).toBe(1660000);
    expect(snap.hero.investmentsTotalCents).toBe(4000000);
    expect(snap.hero.goalsSavedCents).toBe(2000000);

    // MSI proration: Tecnologia budget counts only 1/12 ($1,000), not $12,000
    const techBudget = snap.budgets.find((b) => b.category === "Tecnología");
    expect(techBudget?.spentCents).toBe(100000);
    expect(techBudget?.status).toBe("ok");

    // Credit card statement & last4 preserved, no PII leaked
    expect(snap.creditCards[0]?.last4).toBe("4821");
    expect(snap.creditCards[0]?.paymentToAvoidInterestCents).toBe(100000);
    const serialized = JSON.stringify(snap);
    expect(serialized).not.toContain("012180001234567890");
    expect(serialized).not.toContain("Juan Perez");
    expect(serialized).not.toContain("Secreto bancario privado");
    expect(serialized).not.toContain("data:image/png");

    // Upcoming bills combine fixed item + credit card due within 14 days
    expect(snap.upcomingBills.map((b) => b.kind)).toContain("fixed_item");
    expect(snap.upcomingBills.map((b) => b.kind)).toContain("credit_card_due");

    // Daily pulse tracks today's spend & MSI label
    expect(snap.dailyPulse.spentTodayCents).toBe(10000);
    expect(snap.dailyPulse.recentTransactions.some((t) => t.msiLabel?.includes("12 MSI"))).toBe(true);

    // Investment projection populated
    expect(snap.investments[0]?.annualRatePct).toBe(12.5);
    expect(snap.investments[0]?.suggestedYieldCents).toBeGreaterThan(0);
  });

  it("includes deduplicated expenseCategories and incomeCategories with custom categories", () => {
    const snap = buildWidgetDomainSnapshot({
      accounts: makeAccounts(),
      transactions: [],
      fixedItems: [],
      goals: [],
      debts: [],
      budgets: [],
      currency: "MXN",
      appTheme: "light",
      appAccent: "emerald",
      customCategories: [
        { id: "cat-1", name: "Mascotas VIP", emoji: "🐶" },
        { id: "cat-2", name: "Alimentación", emoji: "🍔" },
        { id: "cat-3", name: "Freelance Diseño", emoji: "💻" },
      ],
      now: NOW,
    });

    expect(snap.expenseCategories).toBeDefined();
    expect(snap.incomeCategories).toBeDefined();

    // Canonical defaults present
    expect(snap.expenseCategories).toContain("Alimentación");
    expect(snap.expenseCategories).toContain("Transporte");
    expect(snap.incomeCategories).toContain("Trabajo / Sueldo");
    expect(snap.incomeCategories).toContain("Rendimientos");

    // Custom categories appended without duplicates
    expect(snap.expenseCategories).toContain("Mascotas VIP");
    expect(snap.expenseCategories?.filter((c) => c === "Alimentación")).toHaveLength(1);
    expect(snap.incomeCategories?.length).toBeLessThanOrEqual(24);
    expect(snap.expenseCategories?.length).toBeLessThanOrEqual(24);
  });

  it("uses net-worth baseline for hero.trendPct instead of exploding on tiny income", () => {
    const accounts: Account[] = [
      { id: "bank-base", name: "BBVA Nómina", type: "bank", initialBalance: 25930 },
    ];
    const transactions: Transaction[] = [
      {
        id: "tx-small-inc",
        type: "income",
        category: "Rendimientos",
        concept: "Interés",
        amount: 20,
        date: "2026-12-10T12:00:00.000Z",
        accountId: "bank-base",
        paymentMethod: "transfer",
      },
      {
        id: "tx-rent",
        type: "expense",
        category: "Vivienda",
        concept: "Renta",
        amount: 801,
        date: "2026-12-12T12:00:00.000Z",
        accountId: "bank-base",
        paymentMethod: "transfer",
      },
    ];

    const snap = buildWidgetDomainSnapshot({
      accounts,
      transactions,
      fixedItems: [],
      goals: [],
      debts: [],
      budgets: [],
      currency: "MXN",
      appTheme: "dark",
      appAccent: "emerald",
      now: NOW,
    });

    const pct = Number(snap.hero.trendPct);
    expect(Number.isFinite(pct)).toBe(true);
    expect(pct).toBeGreaterThan(-5);
    expect(pct).toBeLessThan(-1);
    expect(snap.hero.trendDirection).toBe("down");
  });
});
