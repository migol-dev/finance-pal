import { describe, expect, it } from "vitest";
import {
  computeBudgetProgress,
  computeCategorySpentCentsForMonth,
  computeCategorySpentForMonth,
  type Budget,
} from "@/lib/budgets";
import {
  fmt,
  type Account,
  type InstallmentMeta,
  type Transaction,
} from "@/lib/finance";
import {
  formatInstallmentBadge,
  getInstallmentMonthlyAmount,
  validateAndBuildTransaction,
} from "@/components/movimientos/transaction-form-utils";

function makeTx(overrides: Partial<Transaction> = {}): Transaction {
  return {
    id: "tx-1",
    type: "expense",
    category: "Alimentación",
    concept: "Compra",
    amount: 500,
    date: "2026-01-15",
    ...overrides,
  };
}

function makeBudget(overrides: Partial<Budget> = {}): Budget {
  return {
    id: "budget-1",
    category: "Alimentación",
    amount: 2000,
    period: "monthly",
    alertThresholds: [80, 100],
    archived: false,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

const CARD: Account = {
  id: "card-1",
  name: "Visa Oro",
  type: "credit_card",
  initialBalance: 0,
  currency: "MXN",
  creditCard: { creditLimit: 30000, cutDay: 20, dueDay: 10 },
};

const BANK: Account = {
  id: "bank-1",
  name: "Cuenta Nómina",
  type: "bank",
  initialBalance: 5000,
  currency: "MXN",
};

describe("CP-04 — Prorrateo MSI exacto en presupuestos", () => {
  it("devenga solo la cuota mensual 1/N en cada mes activo del plan", () => {
    const msiTx = makeTx({
      id: "msi-12",
      amount: 12000,
      date: "2026-01-15",
      installments: {
        months: 12,
        totalAmount: 12000,
        firstBillingMonth: "2026-01",
      },
    });

    for (let month = 0; month < 12; month += 1) {
      expect(
        computeCategorySpentCentsForMonth([msiTx], "Alimentación", 2026, month),
      ).toBe(100000);
      expect(computeCategorySpentForMonth([msiTx], "Alimentación", 2026, month)).toBe(
        1000,
      );
    }
    expect(computeCategorySpentCentsForMonth([msiTx], "Alimentación", 2026, 12)).toBe(0);
    expect(computeCategorySpentCentsForMonth([msiTx], "Alimentación", 2027, 0)).toBe(0);
  });

  it("reparte centavos residuales exactos (100000 / 3) sin perder ni duplicar centavos", () => {
    const msiTx = makeTx({
      id: "msi-3",
      amount: 1000,
      date: "2026-03-10",
      installments: {
        months: 3,
        totalAmount: 1000,
        firstBillingMonth: "2026-03",
      },
    });

    expect(computeCategorySpentCentsForMonth([msiTx], "Alimentación", 2026, 2)).toBe(
      33334,
    );
    expect(computeCategorySpentCentsForMonth([msiTx], "Alimentación", 2026, 3)).toBe(
      33333,
    );
    expect(computeCategorySpentCentsForMonth([msiTx], "Alimentación", 2026, 4)).toBe(
      33333,
    );
    const sum =
      computeCategorySpentCentsForMonth([msiTx], "Alimentación", 2026, 2) +
      computeCategorySpentCentsForMonth([msiTx], "Alimentación", 2026, 3) +
      computeCategorySpentCentsForMonth([msiTx], "Alimentación", 2026, 4);
    expect(sum).toBe(100000);
  });

  it("cuenta gastos de 1 pago solo en su mes calendario y respeta categoría normalizada", () => {
    const single = makeTx({
      id: "single",
      category: "  alimentación ",
      amount: 123.45,
      date: "2026-02-28",
    });
    expect(computeCategorySpentForMonth([single], "Alimentación", 2026, 1)).toBe(123.45);
    expect(computeCategorySpentForMonth([single], "Alimentación", 2026, 0)).toBe(0);
    expect(computeCategorySpentForMonth([single], "Alimentación", 2026, 2)).toBe(0);
  });

  it("excluye traspasos internos, ingresos, ahorros y cargos de otra categoría", () => {
    const txs: Transaction[] = [
      makeTx({ id: "ok", amount: 250.1, date: "2026-01-05" }),
      makeTx({ id: "msi", amount: 1200, date: "2026-01-08", installments: {
        months: 6,
        totalAmount: 1200,
        firstBillingMonth: "2026-01",
      } }),
      makeTx({ id: "transfer", type: "transfer", amount: 800, date: "2026-01-10" }),
      makeTx({
        id: "legacy-transfer",
        type: "expense",
        transferToAccountId: "acc-2",
        amount: 450,
        date: "2026-01-11",
      }),
      makeTx({ id: "income", type: "income", amount: 1500, date: "2026-01-12" }),
      makeTx({ id: "saving", type: "saving", amount: 300, date: "2026-01-13" }),
      makeTx({ id: "other-cat", category: "Ocio", amount: 999, date: "2026-01-14" }),
    ];

    const spent = computeCategorySpentCentsForMonth(
      txs,
      "Alimentación",
      2026,
      0,
      ["acc-1", "acc-2"],
    );
    // 250.10 + 1200/6 (200.00) = 450.10
    expect(spent).toBe(45010);
  });

  it("integra el prorrateo MSI en computeBudgetProgress y remaining del presupuesto", () => {
    const budget = makeBudget({ amount: 2000 });
    const msiTx = makeTx({
      id: "laptop",
      amount: 12000,
      date: "2026-01-10",
      installments: {
        months: 12,
        totalAmount: 12000,
        firstBillingMonth: "2026-01",
      },
    });

    const jan = computeBudgetProgress(budget, [msiTx], {
      year: 2026,
      month: 0,
      now: new Date(2026, 0, 15, 12, 0, 0),
    });
    expect(jan.spent).toBe(1000);
    expect(jan.remaining).toBe(1000);
    expect(jan.pct).toBe(50);
    expect(jan.status).toBe("ok");

    const feb = computeBudgetProgress(budget, [msiTx], { year: 2026, month: 1 });
    expect(feb.spent).toBe(1000);
    expect(feb.remaining).toBe(1000);
  });

  it("respeta cuotas ya pagadas y liquidación anticipada en el devengo mensual", () => {
    const meta: InstallmentMeta = {
      months: 6,
      totalAmount: 6000,
      alreadyPaidCount: 2,
      firstBillingMonth: "2026-01",
    };
    const partial = makeTx({ amount: 6000, date: "2026-01-05", installments: meta });
    // Faltan 4 cuotas: ene, feb, mar, abr
    expect(computeCategorySpentForMonth([partial], "Alimentación", 2026, 0)).toBe(1000);
    expect(computeCategorySpentForMonth([partial], "Alimentación", 2026, 3)).toBe(1000);
    expect(computeCategorySpentForMonth([partial], "Alimentación", 2026, 4)).toBe(0);

    const settled = makeTx({
      amount: 6000,
      date: "2026-01-05",
      installments: { ...meta, settledEarlyAt: "2026-03-10" },
    });
    expect(computeCategorySpentForMonth([settled], "Alimentación", 2026, 1)).toBe(1000);
    expect(computeCategorySpentForMonth([settled], "Alimentación", 2026, 2)).toBe(2000);
    expect(computeCategorySpentForMonth([settled], "Alimentación", 2026, 3)).toBe(0);
  });

  it("construye InstallmentMeta desde el formulario usando el día de corte", () => {
    const payload = validateAndBuildTransaction({
      type: "expense",
      concept: "Laptop",
      amount: "12000",
      category: "Tecnología",
      date: "2026-01-25",
      accountId: "card-1",
      transferToAccountId: "",
      paymentMethod: "card",
      note: "",
      accounts: [BANK, CARD],
      installmentMonths: 12,
      alreadyPaidCount: 2,
    });

    expect(payload).not.toBeNull();
    expect(payload?.installments).toEqual({
      months: 12,
      totalAmount: 12000,
      alreadyPaidCount: 2,
      firstBillingMonth: "2026-02",
    });

    const beforeCut = validateAndBuildTransaction({
      type: "expense",
      concept: "Súper",
      amount: "1200",
      category: "Alimentación",
      date: "2026-01-10",
      accountId: "card-1",
      transferToAccountId: "",
      paymentMethod: "card",
      note: "",
      accounts: [BANK, CARD],
      installmentMonths: 6,
    });
    expect(beforeCut?.installments?.firstBillingMonth).toBe("2026-01");

    const single = validateAndBuildTransaction({
      type: "expense",
      concept: "Café",
      amount: "80",
      category: "Alimentación",
      date: "2026-01-10",
      accountId: "card-1",
      transferToAccountId: "",
      paymentMethod: "card",
      note: "",
      accounts: [BANK, CARD],
      installmentMonths: 1,
    });
    expect(single?.installments).toBeUndefined();
  });

  it("calcula cuota mensual y etiqueta de badge MSI con ajuste de centavos", () => {
    expect(getInstallmentMonthlyAmount(12000, 12)).toBe(1000);
    expect(getInstallmentMonthlyAmount(1000, 3, 0)).toBe(333.34);
    expect(getInstallmentMonthlyAmount(1000, 3, 1)).toBe(333.33);
    expect(getInstallmentMonthlyAmount(500, 1)).toBe(500);

    const active = makeTx({
      amount: 12000,
      installments: {
        months: 12,
        totalAmount: 12000,
        firstBillingMonth: "2026-01",
      },
    });
    expect(formatInstallmentBadge(active)).toBe(`12 MSI · ${fmt(1000)}/mes`);
    expect(formatInstallmentBadge(makeTx({ amount: 100 }))).toBeNull();

    const settled = makeTx({
      amount: 12000,
      installments: {
        months: 12,
        totalAmount: 12000,
        firstBillingMonth: "2026-01",
        settledEarlyAt: "2026-03-10",
      },
    });
    expect(formatInstallmentBadge(settled)).toBe("12 MSI · Liquidado");
  });
});
