import { describe, it, expect, beforeEach, vi } from "vitest";
import { create } from "zustand";
import {
  DEFAULT_NOTIFICATION_PREFS,
  computeBalances,
  computeCreditCardStatement,
  computeInvestmentProjection,
  getEffectiveExpenseCentsForMonth,
  listActiveInstallmentPlansForCard,
  type Account,
  type ChangeLogEntry,
  type Debt,
  type Goal,
  type GoalFolder,
  type Transaction,
} from "@/lib/finance";
import { computeBudgetProgress } from "@/lib/budgets";
import { computeCreditCardNotifications } from "@/lib/notifications";
import { makeInitialDraft, resolveTypePayload } from "@/components/cuentas/account-form-logic";
import { validateAndBuildTransaction } from "@/components/movimientos/transaction-form-utils";
import {
  buildFolderTree,
  countFolderGoals,
  getDescendantFolderIds,
} from "@/components/metas/goal-helpers";
import { createTransactionSlice, type TransactionSlice } from "@/store/slices/transaction-slice";
import { createGoalSlice, type GoalSlice } from "@/store/slices/goal-slice";
import { createDebtSlice, type DebtSlice } from "@/store/slices/debt-slice";
import { sanitizeMigratedData } from "@/lib/schema-migrations";
import { deleteReceipt } from "@/lib/encrypted-storage";

vi.mock("@/lib/encrypted-storage", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/encrypted-storage")>();
  return {
    ...actual,
    saveReceipt: vi.fn(async () => {}),
    deleteReceipt: vi.fn(async () => {}),
  };
});

type TestStore = TransactionSlice &
  GoalSlice &
  DebtSlice & { accounts: Account[]; changeLog: ChangeLogEntry[] };

function makeStore(initialAccounts: Account[] = []) {
  return create<TestStore>()((set, get, api) => ({
    accounts: initialAccounts,
    changeLog: [],
    ...createTransactionSlice(set, get, api),
    ...createGoalSlice(set, get, api),
    ...createDebtSlice(set, get, api),
  }));
}

describe("Fase 3 CP-L01 — Accounting & edge-case regressions (v3.0.1)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("LOG-M03-01: preserves bank -> cash transfer origin account instead of turning it into cash -> cash", async () => {
    const bank: Account = { id: "11111111-1111-4111-8111-111111111111", name: "BBVA", type: "bank", initialBalance: 10000 };
    const cash: Account = { id: "22222222-2222-4222-8222-222222222222", name: "Efectivo", type: "cash", initialBalance: 0 };
    const store = makeStore([bank, cash]);

    await store.getState().addTx({
      type: "transfer",
      category: "Traspaso",
      concept: "Retiro cajero",
      amount: 1000,
      date: "2026-10-10T12:00:00.000Z",
      accountId: bank.id,
      transferToAccountId: cash.id,
      paymentMethod: "cash",
    });

    const balances = computeBalances([bank, cash], store.getState().transactions, []);
    expect(balances[bank.id]).toBe(9000);
    expect(balances[cash.id]).toBe(1000);
  });

  it("LOG-M03-02: clears installments when editing MSI to bank/non-MSI/income", async () => {
    const card: Account = {
      id: "33333333-3333-4333-8333-333333333333",
      name: "Nu",
      type: "credit_card",
      initialBalance: 0,
      creditCard: { creditLimit: 20000, cutDay: 15, dueDay: 10 },
    };
    const bank: Account = { id: "44444444-4444-4444-8444-444444444444", name: "Débito", type: "bank", initialBalance: 5000 };
    const store = makeStore([card, bank]);
    const txId = "55555555-5555-4555-8555-555555555555";

    await store.getState().addTx({
      id: txId,
      type: "expense",
      category: "Tecnología",
      concept: "Laptop",
      amount: 6000,
      date: "2026-10-01T12:00:00.000Z",
      accountId: card.id,
      paymentMethod: "card",
      installments: { months: 6, totalAmount: 6000, firstBillingMonth: "2026-10" },
    });

    const built = validateAndBuildTransaction({
      type: "expense",
      concept: "Laptop",
      amount: "6000",
      category: "Tecnología",
      date: "2026-10-01",
      accountId: bank.id,
      transferToAccountId: "",
      paymentMethod: "card",
      note: "",
      installmentMonths: 1,
      accounts: [card, bank],
    });
    expect(built).not.toBeNull();
    expect("installments" in built!).toBe(true);
    expect(built!.installments).toBeUndefined();

    await store.getState().updateTx(txId, built!);
    const updated = store.getState().transactions.find((t) => t.id === txId);
    expect(updated?.installments).toBeUndefined();
    expect("installments" in (updated ?? {})).toBe(false);
  });

  it("LOG-M02-01: carries unpaid prior-cycle balance, counts refunds and applies pre-cut credit", () => {
    const card: Account = {
      id: "card-1",
      name: "Visa",
      type: "credit_card",
      initialBalance: 0,
      creditCard: { creditLimit: 30000, cutDay: 15, dueDay: 10 },
    };
    const unpaidOld: Transaction = {
      id: "old",
      type: "expense",
      category: "Compras",
      concept: "Compra 2 ciclos atrás",
      amount: 10000,
      date: "2026-04-10",
      accountId: "card-1",
    };
    const currentCycle: Transaction = {
      id: "cur",
      type: "expense",
      category: "Compras",
      concept: "Compra actual",
      amount: 500,
      date: "2026-06-05",
      accountId: "card-1",
    };
    const refund: Transaction = {
      id: "ref",
      type: "income",
      category: "Reembolso",
      concept: "Devolución",
      amount: 200,
      date: "2026-06-18",
      accountId: "card-1",
    };
    const statement = computeCreditCardStatement(
      card,
      [unpaidOld, currentCycle, refund],
      [],
      new Date(2026, 5, 20, 12),
    );
    expect(statement.statementTotalDue).toBe(10500);
    expect(statement.paymentToAvoidInterest).toBe(10300);

    const creditBalanceCard = computeCreditCardStatement(
      { ...card, initialBalance: 400 },
      [currentCycle],
      [],
      new Date(2026, 5, 20, 12),
    );
    expect(creditBalanceCard.statementTotalDue).toBe(100);
    expect(creditBalanceCard.paymentToAvoidInterest).toBe(100);
  });

  it("LOG-M02-02: preserves positive credit-card initialBalance (saldo a favor) on edit", () => {
    const card: Account = {
      id: "card-credit",
      name: "Nu",
      type: "credit_card",
      initialBalance: 2500,
      creditCard: { creditLimit: 20000, cutDay: 15, dueDay: 10 },
    };
    const draft = makeInitialDraft(card, "credit_card");
    const payload = resolveTypePayload({ ...draft, name: "Nu Oro" }, 2500, card);
    expect(payload.initialBalance).toBe(2500);
  });

  it("LOG-M02-05: stops term investment yield accrual after maturity and initializes lastYieldCreditedAt on create", () => {
    const matured = computeInvestmentProjection(
      100000,
      {
        annualRatePct: 10,
        liquidity: "term",
        compounding: "at_maturity",
        maturityDate: "2026-06-10",
        lastYieldCreditedAt: "2026-06-01",
      },
      new Date(2026, 6, 30),
    );
    expect(matured.isMatured).toBe(true);
    expect(matured.daysSinceLastCredit).toBe(9);

    const draft = makeInitialDraft(null, "investment");
    const payload = resolveTypePayload(
      { ...draft, annualRatePct: "10", liquidity: "instant", compounding: "daily" },
      10000,
      null,
    );
    expect(payload.investment?.lastYieldCreditedAt).toBeTruthy();
  });

  it("LOG-M02-07: recognizes full remaining MSI principal when settled early before firstBillingMonth", () => {
    const tx: Transaction = {
      id: "msi-pre",
      type: "expense",
      category: "Tecnología",
      concept: "Monitor",
      amount: 6000,
      date: "2026-03-28",
      accountId: "card-1",
      installments: {
        months: 6,
        totalAmount: 6000,
        firstBillingMonth: "2026-04",
        settledEarlyAt: "2026-03-30",
      },
    };
    expect(getEffectiveExpenseCentsForMonth(tx, 2026, 2)).toBe(600000);
    expect(getEffectiveExpenseCentsForMonth(tx, 2026, 3)).toBe(0);
  });

  it("FUNC-M02-05: excludes future-dated MSI purchases from deferredMsiTotal and activePlansCount", () => {
    const card: Account = {
      id: "card-1",
      name: "Nu",
      type: "credit_card",
      initialBalance: 0,
      creditCard: { creditLimit: 20000, cutDay: 15, dueDay: 10 },
    };
    const futureMsi: Transaction = {
      id: "future-msi",
      type: "expense",
      category: "Viajes",
      concept: "Boleto futuro",
      amount: 12000,
      date: "2026-08-01",
      accountId: "card-1",
      installments: { months: 12, totalAmount: 12000, firstBillingMonth: "2026-08" },
    };
    const ref = new Date(2026, 5, 20, 12);
    const statement = computeCreditCardStatement(card, [futureMsi], [], ref);
    expect(statement.totalUsed).toBe(0);
    expect(statement.deferredMsiTotal).toBe(0);
    expect(statement.activePlansCount).toBe(0);
    expect(listActiveInstallmentPlansForCard(card, [futureMsi], ref)).toHaveLength(0);
  });

  it("LOG-M03-04: schedules upcoming credit card alerts when due date is > 5 days away", () => {
    const card: Account = {
      id: "card-1",
      name: "Visa",
      type: "credit_card",
      initialBalance: -2000,
      creditCard: { creditLimit: 10000, cutDay: 5, dueDay: 20 },
    };
    const alerts = computeCreditCardNotifications(
      [card],
      [],
      [],
      {
        ...DEFAULT_NOTIFICATION_PREFS,
        enabled: true,
        localEnabled: true,
        creditCardReminders: true,
        creditCardUpcomingDays: [5, 2, 0],
      },
      new Date(2026, 9, 10, 9, 0, 0),
    );
    expect(alerts).toHaveLength(3);
  });

  it("LOG-M03-05: handles budget amount <= 0 and ignores transfers to deleted accounts", () => {
    const progress = computeBudgetProgress(
      {
        id: "b-1",
        category: "Comida",
        amount: 0,
        period: "monthly",
        archived: false,
        alertThresholds: [80, 100],
        createdAt: "2026-01-01",
        updatedAt: "2026-01-01",
      },
      [
        {
          id: "tx-1",
          type: "expense",
          category: "Comida",
          concept: "Comida",
          amount: 100,
          date: "2026-10-05",
          accountId: "a1",
        },
        {
          id: "tx-tr",
          type: "expense",
          category: "Comida",
          concept: "Traspaso",
          amount: 500,
          date: "2026-10-06",
          accountId: "a1",
          transferToAccountId: "deleted-acc",
        },
      ],
      { year: 2026, month: 9, accountIds: ["a1"] },
    );
    expect(progress.spent).toBe(100);
    expect(progress.pct).toBe(0);
    expect(progress.status).toBe("exceeded");
  });

  it("LOG-M04-01: caps goal withdrawal income at goal.saved so no phantom money is created", () => {
    const bank: Account = { id: "66666666-6666-4666-8666-666666666666", name: "Banco", type: "bank", initialBalance: 1000 };
    const store = makeStore([bank]);
    const goal: Goal = {
      id: "77777777-7777-4777-8777-777777777777",
      name: "Fondo",
      target: 1000,
      saved: 100,
      emoji: "",
      color: "gradient-emerald",
      createdAt: "2026-01-01T00:00:00.000Z",
      contributions: [],
    };
    store.setState({ goals: [goal] });
    store.getState().contributeGoal(goal.id, -500, "2026-10-10T12:00:00.000Z", bank.id);

    expect(store.getState().goals[0].saved).toBe(0);
    expect(store.getState().goals[0].contributions?.[0].amount).toBe(-100);
    expect(store.getState().transactions[0].amount).toBe(100);
    expect(store.getState().transactions[0].type).toBe("income");
  });

  it("LOG-M04-02 & FUNC-M04-04: removes nested folders recursively and survives cyclic folder graphs", () => {
    const store = makeStore([]);
    const fA: GoalFolder = { id: "a", name: "A", color: "emerald", order: 0, createdAt: "2026-01-01" };
    const fB: GoalFolder = { id: "b", name: "B", parentId: "a", color: "emerald", order: 1, createdAt: "2026-01-01" };
    const fC: GoalFolder = { id: "c", name: "C", parentId: "b", color: "emerald", order: 2, createdAt: "2026-01-01" };
    const g: Goal = {
      id: "g1",
      name: "Meta nieta",
      target: 100,
      saved: 0,
      emoji: "",
      color: "emerald",
      folderId: "c",
      createdAt: "2026-01-01",
    };
    store.setState({ goalFolders: [fA, fB, fC], goals: [g] });
    store.getState().removeGoalFolder("a");
    expect(store.getState().goalFolders).toHaveLength(0);
    expect(store.getState().goals[0].folderId).toBeUndefined();

    const cyclicA: GoalFolder = { id: "ca", name: "CA", parentId: "cb", color: "emerald", order: 0, createdAt: "2026-01-01" };
    const cyclicB: GoalFolder = { id: "cb", name: "CB", parentId: "ca", color: "emerald", order: 1, createdAt: "2026-01-01" };
    expect(getDescendantFolderIds([cyclicA, cyclicB], "ca").size).toBe(2);
    expect(countFolderGoals([{ ...g, folderId: "ca" }], [cyclicA, cyclicB], "ca")).toBe(1);
    expect(buildFolderTree([cyclicA, cyclicB]).length).toBeGreaterThan(0);
  });

  it("FUNC-M04-03: deletes __receipt: references from IndexedDB on removeDebt and removeDebtPayment", () => {
    const debt: Debt = {
      id: "88888888-8888-4888-8888-888888888888",
      person: "Ana",
      concept: "Préstamo",
      amount: 1000,
      date: "2026-10-01",
      payments: [
        { id: "p-1", amount: 200, date: "2026-10-02", receipt: "__receipt:pay:p-1" },
        { id: "p-2", amount: 300, date: "2026-10-03", receipt: "__receipt:pay:p-2" },
      ],
    };
    const store = makeStore([]);
    store.setState({ debts: [debt] });
    store.getState().removeDebtPayment(debt.id, "p-1");
    expect(deleteReceipt).toHaveBeenCalledWith("pay:p-1");

    store.getState().removeDebt(debt.id);
    expect(deleteReceipt).toHaveBeenCalledWith("pay:p-2");
  });

  it("LOG-M05-01: defaults accentColor to emerald and avoids cash fallback for missing paymentMethod", () => {
    const result = sanitizeMigratedData({
      transactions: [{ id: "t1", amount: 50, type: "expense", concept: "Test", category: "Otros", date: "2026-01-01" }],
    });
    expect(result.appSettings?.accentColor).toBe("emerald");
    expect(result.transactions[0].paymentMethod).toBeUndefined();
  });
});
