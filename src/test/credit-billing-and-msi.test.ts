import { describe, it, expect } from "vitest";
import {
  addMonthsToYearMonth,
  computeBalances,
  computeCreditCardStatement,
  diffMonthsBetweenYearMonths,
  formatYearMonth,
  fromCents,
  getEffectiveExpenseCentsForMonth,
  getTrackedPrincipalCents,
  listActiveInstallmentPlansForCard,
  parseYearMonth,
  resolveCreditBillingWindow,
  resolveFirstBillingMonth,
  splitInstallmentCents,
  toCents,
} from "@/lib/finance";
import {
  allowedMethodsForAccount,
  getEligibleAccountsForMethod,
  validateTransferAccounts,
} from "@/lib/payment-method-rules";
import type { Account, Transaction } from "@/lib/finance";

function expense(overrides: Partial<Transaction> = {}): Transaction {
  return {
    id: "tx-expense",
    type: "expense",
    category: "Compras",
    concept: "Compra",
    amount: 1000,
    date: "2026-06-10",
    accountId: "bank-1",
    ...overrides,
  };
}

const CREDIT_CARD: Account = {
  id: "card-1",
  name: "Tarjeta Nu",
  type: "credit_card",
  initialBalance: 0,
  creditCard: { creditLimit: 20000, cutDay: 15, dueDay: 10 },
};

describe("installment cents helpers", () => {
  it("splits 100000 cents into 3 exact installments summing the total", () => {
    const parts = splitInstallmentCents(100000, 3);
    expect(parts).toEqual([33334, 33333, 33333]);
    expect(parts.reduce((a, b) => a + b, 0)).toBe(100000);
  });

  it("handles remainder larger than 1 and protects invalid months", () => {
    const parts = splitInstallmentCents(101, 6);
    expect(parts).toEqual([17, 17, 17, 17, 17, 16]);
    expect(parts.reduce((a, b) => a + b, 0)).toBe(101);
    expect(splitInstallmentCents(100, 0)).toEqual([]);
  });

  it("converts currency amounts to integer cents and back", () => {
    expect(toCents(12.34)).toBe(1234);
    expect(toCents(0.1 + 0.2)).toBe(30);
    expect(fromCents(1234)).toBe(12.34);
  });

  it("formats, parses, adds and diffs year-month keys", () => {
    expect(formatYearMonth(2026, 0)).toBe("2026-01");
    expect(formatYearMonth(2026, 12)).toBe("2027-01");
    expect(parseYearMonth("2026-12")).toEqual({ year: 2026, month: 11 });
    expect(parseYearMonth("2026-13")).toBeNull();
    expect(addMonthsToYearMonth("2026-12", 1)).toBe("2027-01");
    expect(addMonthsToYearMonth("2026-01", -1)).toBe("2025-12");
    expect(diffMonthsBetweenYearMonths("2025-11", "2026-02")).toBe(3);
  });
});

describe("resolveFirstBillingMonth", () => {
  it("uses the same month when purchase day is on or before the cut day", () => {
    expect(resolveFirstBillingMonth("2026-02-10", 15)).toBe("2026-02");
    expect(resolveFirstBillingMonth("2026-02-15", 15)).toBe("2026-02");
  });

  it("moves to the next month when purchase day is after the cut day", () => {
    expect(resolveFirstBillingMonth("2026-02-20", 15)).toBe("2026-03");
    expect(resolveFirstBillingMonth("2026-12-20", 15)).toBe("2027-01");
  });

  it("clamps cut day to 28/29/30 day months", () => {
    expect(resolveFirstBillingMonth("2026-02-28", 31)).toBe("2026-02");
    expect(resolveFirstBillingMonth("2024-02-29", 31)).toBe("2024-02");
    expect(resolveFirstBillingMonth("2026-04-30", 31)).toBe("2026-04");
  });

  it("falls back to the calendar month without cut day", () => {
    expect(resolveFirstBillingMonth("2026-05-31")).toBe("2026-05");
  });
});

describe("getEffectiveExpenseCentsForMonth", () => {
  it("returns the full amount only in the transaction month for single payment", () => {
    const tx = expense({ amount: 5000, date: "2026-05-10" });
    expect(getEffectiveExpenseCentsForMonth(tx, 2026, 4)).toBe(500000);
    expect(getEffectiveExpenseCentsForMonth(tx, 2026, 5)).toBe(0);
  });

  it("prorates MSI into 1/N exact cents across the schedule months", () => {
    const tx = expense({
      amount: 1000,
      installments: {
        months: 3,
        totalAmount: 1000,
        firstBillingMonth: "2026-05",
      },
    });
    expect(getEffectiveExpenseCentsForMonth(tx, 2026, 4)).toBe(33334);
    expect(getEffectiveExpenseCentsForMonth(tx, 2026, 5)).toBe(33333);
    expect(getEffectiveExpenseCentsForMonth(tx, 2026, 6)).toBe(33333);
    expect(getEffectiveExpenseCentsForMonth(tx, 2026, 7)).toBe(0);
    expect(getEffectiveExpenseCentsForMonth(tx, 2026, 3)).toBe(0);
  });

  it("skips installments already paid before using the app", () => {
    const tx = expense({
      amount: 1200,
      installments: {
        months: 3,
        totalAmount: 1200,
        alreadyPaidCount: 1,
        firstBillingMonth: "2026-05",
      },
    });
    expect(getEffectiveExpenseCentsForMonth(tx, 2026, 4)).toBe(40000);
    expect(getEffectiveExpenseCentsForMonth(tx, 2026, 5)).toBe(40000);
    expect(getEffectiveExpenseCentsForMonth(tx, 2026, 6)).toBe(0);
  });

  it("credits all remaining installments in the early settlement month", () => {
    const tx = expense({
      amount: 1000,
      installments: {
        months: 3,
        totalAmount: 1000,
        firstBillingMonth: "2026-05",
        settledEarlyAt: "2026-06-10",
      },
    });
    expect(getEffectiveExpenseCentsForMonth(tx, 2026, 4)).toBe(33334);
    expect(getEffectiveExpenseCentsForMonth(tx, 2026, 5)).toBe(66666);
    expect(getEffectiveExpenseCentsForMonth(tx, 2026, 6)).toBe(0);
  });

  it("returns zero for non-expense transactions", () => {
    const income = expense({ type: "income", amount: 500 });
    const transfer = expense({ type: "transfer", amount: 500 });
    expect(getEffectiveExpenseCentsForMonth(income, 2026, 5)).toBe(0);
    expect(getEffectiveExpenseCentsForMonth(transfer, 2026, 5)).toBe(0);
  });
});

describe("getTrackedPrincipalCents", () => {
  it("returns only remaining installments for prior-paid MSI purchases", () => {
    const tx = expense({
      amount: 1000,
      installments: {
        months: 3,
        totalAmount: 1000,
        alreadyPaidCount: 1,
        firstBillingMonth: "2026-05",
      },
    });
    expect(getTrackedPrincipalCents(tx)).toBe(66666);
  });

  it("returns full tracked total without prior payments and supports non-MSI", () => {
    const tx = expense({
      amount: 1000,
      installments: { months: 3, totalAmount: 1000, firstBillingMonth: "2026-05" },
    });
    expect(getTrackedPrincipalCents(tx)).toBe(100000);
    expect(getTrackedPrincipalCents(expense({ amount: 100.5 }))).toBe(10050);
  });
});

describe("listActiveInstallmentPlansForCard", () => {
  it("tracks paid count, remaining amount and next billing month", () => {
    const tx = expense({
      accountId: "card-1",
      amount: 12000,
      date: "2026-04-10",
      installments: {
        months: 12,
        totalAmount: 12000,
        alreadyPaidCount: 2,
        firstBillingMonth: "2026-05",
      },
    });
    const beforeCut = listActiveInstallmentPlansForCard(
      CREDIT_CARD,
      [tx],
      new Date(2026, 4, 10),
    );
    expect(beforeCut).toHaveLength(1);
    expect(beforeCut[0]).toMatchObject({
      months: 12,
      paidCount: 2,
      remainingCount: 10,
      monthlyCents: 100000,
      remainingCents: 1000000,
      totalCents: 1200000,
      nextBillingMonth: "2026-05",
      isSettled: false,
    });

    const afterCut = listActiveInstallmentPlansForCard(
      CREDIT_CARD,
      [tx],
      new Date(2026, 4, 20),
    );
    expect(afterCut[0]).toMatchObject({
      paidCount: 3,
      remainingCount: 9,
      remainingCents: 900000,
      nextBillingMonth: "2026-06",
      isSettled: false,
    });
  });

  it("excludes early-settled plans from active list", () => {
    const tx = expense({
      accountId: "card-1",
      amount: 1200,
      installments: {
        months: 12,
        totalAmount: 1200,
        firstBillingMonth: "2026-05",
        settledEarlyAt: "2026-05-20",
      },
    });
    expect(
      listActiveInstallmentPlansForCard(CREDIT_CARD, [tx], new Date(2026, 4, 20)),
    ).toEqual([]);
  });
});

describe("computeBalances with credit and MSI", () => {
  it("uses tracked principal for prior-paid MSI and applies card payments as transfers", () => {
    const bank: Account = {
      id: "bank-1",
      name: "Débito",
      type: "bank",
      initialBalance: 10000,
    };
    const tx = expense({
      accountId: "card-1",
      amount: 12000,
      date: "2026-05-01",
      installments: {
        months: 12,
        totalAmount: 12000,
        alreadyPaidCount: 3,
        firstBillingMonth: "2026-05",
      },
    });
    const cardPayment: Transaction = {
      id: "pay-1",
      type: "transfer",
      category: "Pago de tarjeta",
      concept: "Pago Tarjeta Nu",
      amount: 9000,
      date: "2026-05-15",
      accountId: "bank-1",
      transferToAccountId: "card-1",
    };
    const balances = computeBalances([bank, CREDIT_CARD], [tx, cardPayment], []);
    expect(balances["card-1"]).toBe(0);
    expect(balances["bank-1"]).toBe(1000);
    expect(getEffectiveExpenseCentsForMonth(cardPayment, 2026, 4)).toBe(0);
  });

  it("never falls back to credit_card or investment accounts for cash methods", () => {
    const investment: Account = {
      id: "inv-1",
      name: "Cajita",
      type: "investment",
      initialBalance: 5000,
    };
    const other: Account = {
      id: "other-1",
      name: "Vales",
      type: "other",
      initialBalance: 100,
    };
    const unnamed = expense({
      id: "tx-no-account",
      accountId: undefined,
      paymentMethod: undefined,
      amount: 50,
    });
    const balances = computeBalances([CREDIT_CARD, investment, other], [unnamed], []);
    expect(balances["card-1"]).toBe(0);
    expect(balances["inv-1"]).toBe(5000);
    expect(balances["other-1"]).toBe(50);
  });
});

describe("payment-method-rules v3", () => {
  const accounts: Account[] = [
    { id: "cash-1", name: "Efectivo", type: "cash" },
    { id: "bank-1", name: "Débito", type: "bank" },
    { id: "card-1", name: "Crédito", type: "credit_card" },
    { id: "inv-1", name: "Cajita", type: "investment" },
    { id: "other-1", name: "Vales", type: "other" },
  ];

  it("returns allowed methods per account type", () => {
    expect(allowedMethodsForAccount({ type: "credit_card" })).toEqual(["card"]);
    expect(allowedMethodsForAccount({ type: "investment" })).toEqual(["transfer"]);
    expect(allowedMethodsForAccount({ type: "cash" })).toEqual(["cash"]);
  });

  it("filters eligible accounts by method and type", () => {
    expect(getEligibleAccountsForMethod(accounts, "transfer", "cash")).toHaveLength(5);
    expect(
      getEligibleAccountsForMethod(accounts, "expense", "card").map((a) => a.id),
    ).toEqual(["bank-1", "card-1", "other-1"]);
    expect(
      getEligibleAccountsForMethod(accounts, "expense", "transfer").map((a) => a.id),
    ).toEqual(["bank-1", "inv-1", "other-1"]);
    expect(
      getEligibleAccountsForMethod(accounts, "saving", "card").map((a) => a.id),
    ).toEqual(["cash-1", "bank-1", "inv-1", "other-1"]);
  });

  it("blocks transfers from credit cards with a clear message", () => {
    const result = validateTransferAccounts(accounts, "card-1", "bank-1");
    expect(result.valid).toBe(false);
    if (!result.valid) {
      expect(result.error).toBe(
        "No puedes transferir saldo desde una tarjeta de crédito; usa Gasto para compras.",
      );
    }
    expect(validateTransferAccounts(accounts, "bank-1", "card-1").valid).toBe(true);
  });
});

describe("resolveCreditBillingWindow", () => {
  it("handles 28-day February cuts clamped from day 31", () => {
    const window = resolveCreditBillingWindow(31, 10, new Date(2026, 1, 15));
    expect(window.lastCutDate).toEqual(new Date(2026, 0, 31, 12));
    expect(window.prevCutDate).toEqual(new Date(2025, 11, 31, 12));
    expect(window.nextCutDate).toEqual(new Date(2026, 1, 28, 12));
    expect(window.paymentDueDate).toEqual(new Date(2026, 1, 10, 12));
    expect(window.daysUntilDue).toBe(-5);
    expect(window.daysUntilNextCut).toBe(13);
    expect(window.statementYearMonth).toBe("2026-01");
    expect(window.nextStatementYearMonth).toBe("2026-02");
  });

  it("handles leap-year February 29, 30-day months and 31-day months", () => {
    const leap = resolveCreditBillingWindow(31, 15, new Date(2024, 1, 29));
    expect(leap.lastCutDate).toEqual(new Date(2024, 1, 29, 12));
    expect(leap.prevCutDate).toEqual(new Date(2024, 0, 31, 12));
    expect(leap.paymentDueDate).toEqual(new Date(2024, 2, 15, 12));

    const thirty = resolveCreditBillingWindow(31, 5, new Date(2026, 3, 30));
    expect(thirty.lastCutDate).toEqual(new Date(2026, 3, 30, 12));
    expect(thirty.paymentDueDate).toEqual(new Date(2026, 4, 5, 12));

    const thirtyOne = resolveCreditBillingWindow(31, 20, new Date(2026, 4, 31));
    expect(thirtyOne.lastCutDate).toEqual(new Date(2026, 4, 31, 12));
    expect(thirtyOne.paymentDueDate).toEqual(new Date(2026, 5, 20, 12));
  });

  it("moves payment due date to next year when dueDay <= cutDay across Dec to Jan", () => {
    const window = resolveCreditBillingWindow(25, 10, new Date(2026, 11, 26));
    expect(window.lastCutDate).toEqual(new Date(2026, 11, 25, 12));
    expect(window.paymentDueDate).toEqual(new Date(2027, 0, 10, 12));
    expect(window.statementYearMonth).toBe("2026-12");
    expect(window.nextCutDate).toEqual(new Date(2027, 0, 25, 12));
    expect(window.nextStatementYearMonth).toBe("2027-01");
  });

  it("handles reference dates before the current month cut", () => {
    const window = resolveCreditBillingWindow(25, 10, new Date(2026, 11, 10));
    expect(window.lastCutDate).toEqual(new Date(2026, 10, 25, 12));
    expect(window.paymentDueDate).toEqual(new Date(2026, 11, 10, 12));
    expect(window.daysUntilDue).toBe(0);
    expect(window.nextCutDate).toEqual(new Date(2026, 11, 25, 12));
  });
});

describe("computeCreditCardStatement", () => {
  const refDate = new Date(2026, 5, 20, 12);

  function buildTransactions(): Transaction[] {
    return [
      expense({ id: "before-period", accountId: "card-1", amount: 500, date: "2026-05-10" }),
      expense({ id: "period-1", accountId: "card-1", amount: 1000, date: "2026-05-20" }),
      expense({ id: "period-2", accountId: "card-1", amount: 600, date: "2026-06-10" }),
      expense({
        id: "msi-1",
        accountId: "card-1",
        amount: 1200,
        date: "2026-05-20",
        installments: { months: 12, totalAmount: 1200, firstBillingMonth: "2026-06" },
      }),
      expense({
        id: "msi-next",
        accountId: "card-1",
        amount: 2400,
        date: "2026-06-18",
        installments: { months: 12, totalAmount: 2400, firstBillingMonth: "2026-07" },
      }),
      expense({ id: "after-cut", accountId: "card-1", amount: 500, date: "2026-06-20" }),
      {
        id: "pay-before-cut",
        type: "transfer",
        category: "Pago de tarjeta",
        concept: "Pago parcial",
        amount: 300,
        date: "2026-06-10",
        accountId: "bank-1",
        transferToAccountId: "card-1",
      },
      {
        id: "pay-after-cut",
        type: "transfer",
        category: "Pago de tarjeta",
        concept: "Pago después del corte",
        amount: 500,
        date: "2026-06-18",
        accountId: "bank-1",
        transferToAccountId: "card-1",
      },
    ];
  }

  it("computes payment to avoid interest, next statement and deferred MSI", () => {
    const statement = computeCreditCardStatement(CREDIT_CARD, buildTransactions(), [], refDate);
    expect(statement.window.statementYearMonth).toBe("2026-06");
    expect(statement.creditLimit).toBe(20000);
    expect(statement.totalUsed).toBe(5400);
    expect(statement.availableCredit).toBe(14600);
    expect(statement.utilizationPct).toBe(27);
    expect(statement.utilizationTone).toBe("healthy");
    expect(statement.statementTotalDue).toBe(1900);
    expect(statement.paymentsAfterLastCut).toBe(500);
    expect(statement.paymentToAvoidInterest).toBe(1400);
    expect(statement.nextStatementBalance).toBe(800);
    expect(statement.deferredMsiTotal).toBe(3500);
    expect(statement.activePlansCount).toBe(2);
  });

  it("classifies moderate and high utilization tones", () => {
    const moderate = computeCreditCardStatement(
      { ...CREDIT_CARD, initialBalance: -14000 },
      [],
      [],
      refDate,
    );
    expect(moderate.utilizationPct).toBe(70);
    expect(moderate.utilizationTone).toBe("moderate");

    const high = computeCreditCardStatement(
      { ...CREDIT_CARD, initialBalance: -20000 },
      [expense({ accountId: "card-1", amount: 1000, date: "2026-05-20" })],
      [],
      refDate,
    );
    expect(high.utilizationPct).toBe(105);
    expect(high.utilizationTone).toBe("high");
    expect(high.availableCredit).toBe(0);
  });

  it("includes negative initial balance on the first cycle without capping payment above totalUsed", () => {
    const card = { ...CREDIT_CARD, initialBalance: -8000 };
    const statement = computeCreditCardStatement(card, [], [], refDate);
    expect(statement.statementTotalDue).toBe(8000);
    expect(statement.paymentToAvoidInterest).toBe(8000);

    const partial = computeCreditCardStatement(
      card,
      [
        {
          id: "pay-partial",
          type: "transfer",
          category: "Pago de tarjeta",
          concept: "Pago parcial",
          amount: 2000,
          date: "2026-06-18",
          accountId: "bank-1",
          transferToAccountId: "card-1",
        },
      ],
      [],
      refDate,
    );
    expect(partial.totalUsed).toBe(6000);
    expect(partial.statementTotalDue).toBe(8000);
    expect(partial.paymentsAfterLastCut).toBe(2000);
    expect(partial.paymentToAvoidInterest).toBe(6000);

    const paid = computeCreditCardStatement(
      card,
      [
        {
          id: "pay-all",
          type: "transfer",
          category: "Pago de tarjeta",
          concept: "Pago total",
          amount: 8000,
          date: "2026-06-18",
          accountId: "bank-1",
          transferToAccountId: "card-1",
        },
      ],
      [],
      refDate,
    );
    expect(paid.totalUsed).toBe(0);
    expect(paid.paymentToAvoidInterest).toBe(0);
  });

  it("does not add transfers or payments to expenses", () => {
    const statement = computeCreditCardStatement(CREDIT_CARD, buildTransactions(), [], refDate);
    expect(statement.statementTotalDue).toBe(1900);
    expect(statement.nextStatementBalance).toBe(800);
  });

  it("classifies cut-day afternoon ISO timestamps by calendar day and handles midnight refDate", () => {
    const cutDayAfternoon = new Date(2026, 5, 15, 19, 30, 0).toISOString();
    const sameDayAfternoon = new Date(2026, 5, 20, 18, 45, 0).toISOString();
    const midnightRef = new Date(2026, 5, 20, 0, 0, 0);
    const statement = computeCreditCardStatement(
      CREDIT_CARD,
      [
        expense({ id: "on-cut-iso", accountId: "card-1", amount: 750, date: cutDayAfternoon }),
        expense({ id: "after-cut-iso", accountId: "card-1", amount: 250, date: sameDayAfternoon }),
      ],
      [],
      midnightRef,
    );
    expect(statement.totalUsed).toBe(1000);
    expect(statement.statementTotalDue).toBe(750);
    expect(statement.paymentToAvoidInterest).toBe(750);
    expect(statement.nextStatementBalance).toBe(250);
  });
});
