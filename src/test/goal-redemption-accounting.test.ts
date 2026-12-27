import { describe, expect, it } from "vitest";
import {
  analyzeGoalFundingPool,
  buildGoalSpendMeta,
  computeBalances,
  computeTotalAvailableInGoals,
  fromCents,
  getBudgetCountableExpenseCentsForMonth,
  getGoalLifecycleState,
  getGoalReleasedCentsForMonth,
  statusForGoal,
  toCents,
  type Account,
  type Goal,
  type Transaction,
} from "@/lib/finance";
import { computeCategorySpentCentsForMonth } from "@/lib/budgets/calc";
import { computeGoalNotifications } from "@/lib/notifications/goal-alerts";
import { buildMonthlyReportModel } from "@/lib/export/pdf/report-data";
import { buildTransactionsCsv } from "@/lib/export/transformers";
import { migrateData, CURRENT_SCHEMA_VERSION } from "@/lib/schema-migrations";
import { spendGoalSchema, finalizeGoalSchema, createTransactionSchema } from "../../api/_lib/mcp/schemas";
import { useFinance } from "@/store/finance-store";

const BANK_ID = "11111111-1111-4111-8111-111111111111";
const CASH_ID = "22222222-2222-4222-8222-222222222222";
const CARD_ID = "33333333-3333-4333-8333-333333333333";
const GOAL_A_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const GOAL_B_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

function baseAccounts(): Account[] {
  return [
    { id: BANK_ID, name: "Débito BBVA", type: "bank", initialBalance: 20000 },
    { id: CASH_ID, name: "Efectivo", type: "cash", initialBalance: 5000 },
    {
      id: CARD_ID,
      name: "TDC Azul",
      type: "credit_card",
      initialBalance: 0,
      creditCard: { creditLimit: 50000, cutDay: 15, dueDay: 5 },
    },
  ];
}

describe("goal-redemption accounting engine", () => {
  it("1. exact spend releases deducted savings with zero double deduction and preserves 100% achievement", () => {
    const accounts = baseAccounts();
    const saveTx: Transaction = {
      id: "44444444-4444-4444-8444-444444444444",
      type: "saving",
      category: "Meta",
      concept: "Aporte Laptop",
      amount: 10000,
      date: "2026-10-10T12:00:00.000Z",
      accountId: BANK_ID,
      paymentMethod: "transfer",
    };
    const goal: Goal = {
      id: GOAL_A_ID,
      name: "Laptop",
      target: 10000,
      saved: 10000,
      emoji: "laptop",
      color: "gradient-primary",
      achievedAt: "2026-10-10T12:00:00.000Z",
      contributions: [
        {
          id: "55555555-5555-4555-8555-555555555555",
          date: "2026-10-10T12:00:00.000Z",
          amount: 10000,
          accountId: BANK_ID,
          txId: saveTx.id,
        },
      ],
    };

    const beforeBalances = computeBalances(accounts, [saveTx], [], undefined, [goal]);
    expect(beforeBalances[BANK_ID]).toBe(10000);
    expect(computeTotalAvailableInGoals([goal], [saveTx], accounts)).toBe(10000);

    const built = buildGoalSpendMeta({
      goal,
      expenseAmountCents: toCents(10000),
      payingAccountId: BANK_ID,
      transactions: [saveTx],
      accounts,
    });
    expect(built.fundedCents).toBe(toCents(10000));
    expect(built.excessCents).toBe(0);
    expect(built.remainingAfterCents).toBe(0);
    expect(built.goalMeta.accountReleases).toEqual([{ accountId: BANK_ID, cents: toCents(10000) }]);

    const spendTx: Transaction = {
      id: "66666666-6666-4666-8666-666666666666",
      type: "expense",
      category: "Tecnología",
      concept: "MacBook",
      amount: 10000,
      date: "2026-12-20T12:00:00.000Z",
      accountId: BANK_ID,
      paymentMethod: "card",
      goalMeta: built.goalMeta,
    };

    const afterBalances = computeBalances(accounts, [saveTx, spendTx], [], undefined, [goal]);
    expect(afterBalances[BANK_ID]).toBe(10000);
    expect(computeTotalAvailableInGoals([goal], [saveTx, spendTx], accounts)).toBe(0);
    expect(statusForGoal(goal)?.kind).toBe("done");
    expect(computeGoalNotifications({ ...goal, deadline: "2026-12-01" }, { enabled: true, localEnabled: true, overdueAlert: true })).toEqual([]);
  });

  it("2. supports multiple partial spends and reverses cleanly when an expense is removed", () => {
    const accounts = baseAccounts();
    const saveTx: Transaction = {
      id: "44444444-4444-4444-8444-444444444441",
      type: "saving",
      category: "Meta",
      concept: "Aporte Viaje",
      amount: 20000,
      date: "2026-09-01T12:00:00.000Z",
      accountId: BANK_ID,
      paymentMethod: "transfer",
    };
    const goal: Goal = {
      id: GOAL_A_ID,
      name: "Viaje",
      target: 20000,
      saved: 20000,
      emoji: "plane",
      color: "gradient-primary",
      contributions: [{ id: "55555555-5555-4555-8555-555555555551", date: saveTx.date, amount: 20000, accountId: BANK_ID, txId: saveTx.id }],
    };

    const flightMeta = buildGoalSpendMeta({ goal, expenseAmountCents: toCents(7500), payingAccountId: BANK_ID, transactions: [saveTx], accounts });
    const flightTx: Transaction = {
      id: "66666666-6666-4666-8666-666666666661",
      type: "expense", category: "Viajes", concept: "Vuelos", amount: 7500, date: "2026-12-10T12:00:00.000Z", accountId: BANK_ID, paymentMethod: "card", goalMeta: flightMeta.goalMeta,
    };

    const hotelMeta = buildGoalSpendMeta({ goal, expenseAmountCents: toCents(8000), payingAccountId: BANK_ID, transactions: [saveTx, flightTx], accounts });
    const hotelTx: Transaction = {
      id: "66666666-6666-4666-8666-666666666662",
      type: "expense", category: "Viajes", concept: "Hotel", amount: 8000, date: "2026-12-11T12:00:00.000Z", accountId: BANK_ID, paymentMethod: "card", goalMeta: hotelMeta.goalMeta,
    };

    const poolAfterTwo = analyzeGoalFundingPool(goal, [saveTx, flightTx, hotelTx], accounts);
    expect(fromCents(poolAfterTwo.availableInGoalCents)).toBe(4500);
    expect(fromCents(poolAfterTwo.spentFromGoalCents)).toBe(15500);
    expect(getGoalLifecycleState(goal, poolAfterTwo)).toBe("ready");

    // Remove hotel -> automatically restores 8000
    const poolAfterRemove = analyzeGoalFundingPool(goal, [saveTx, flightTx], accounts);
    expect(fromCents(poolAfterRemove.availableInGoalCents)).toBe(12500);
  });

  it("3. cash-saved and debit-paid keeps total available invariant while balancing each account 1:1", () => {
    const accounts = baseAccounts();
    const cashSave: Transaction = {
      id: "44444444-4444-4444-8444-444444444442",
      type: "saving", category: "Meta", concept: "Aporte Regalo", amount: 3000, date: "2026-10-01T12:00:00.000Z", accountId: CASH_ID, paymentMethod: "cash",
    };
    const goal: Goal = {
      id: GOAL_A_ID, name: "Regalo", target: 3000, saved: 3000, emoji: "gift", color: "gradient-primary",
      contributions: [{ id: "55555555-5555-4555-8555-555555555552", date: cashSave.date, amount: 3000, accountId: CASH_ID, txId: cashSave.id }],
    };
    const built = buildGoalSpendMeta({ goal, expenseAmountCents: toCents(3000), payingAccountId: BANK_ID, transactions: [cashSave], accounts });
    const debitSpend: Transaction = {
      id: "66666666-6666-4666-8666-666666666663",
      type: "expense", category: "Compras", concept: "Reloj", amount: 3000, date: "2026-12-20T12:00:00.000Z", accountId: BANK_ID, paymentMethod: "card", goalMeta: built.goalMeta,
    };

    const before = computeBalances(accounts, [cashSave], [], undefined, [goal]);
    const after = computeBalances(accounts, [cashSave, debitSpend], [], undefined, [goal]);
    expect(before[CASH_ID] + before[BANK_ID]).toBe(after[CASH_ID] + after[BANK_ID]);
    expect(after[CASH_ID]).toBe(5000);
    expect(after[BANK_ID]).toBe(17000);
  });

  it("4. manual initial saved (never deducted) only reduces paying account balance once", () => {
    const accounts = baseAccounts();
    const goal: Goal = {
      id: GOAL_A_ID, name: "Fondo", target: 5000, saved: 5000, emoji: "piggy", color: "gradient-primary",
      contributions: [{ id: "55555555-5555-4555-8555-555555555553", date: "2026-08-01T12:00:00.000Z", amount: 5000 }],
    };
    const built = buildGoalSpendMeta({ goal, expenseAmountCents: toCents(5000), payingAccountId: BANK_ID, transactions: [], accounts });
    expect(built.goalMeta.accountReleases).toEqual([]);
    expect(built.manualConsumedCents).toBe(toCents(5000));
    const spendTx: Transaction = {
      id: "66666666-6666-4666-8666-666666666664",
      type: "expense", category: "Otros", concept: "Compra", amount: 5000, date: "2026-12-20T12:00:00.000Z", accountId: BANK_ID, paymentMethod: "card", goalMeta: built.goalMeta,
    };
    const after = computeBalances(accounts, [spendTx], [], undefined, [goal]);
    expect(after[BANK_ID]).toBe(15000);
  });

  it("5. excess spend counts only excess in budgets unless countInBudget is true (including MSI proration)", () => {
    const txSingle: Transaction = {
      id: "66666666-6666-4666-8666-666666666665",
      type: "expense", category: "Viajes", concept: "Tour", amount: 6000, date: "2026-12-15T12:00:00.000Z", accountId: BANK_ID,
      goalMeta: { goalId: GOAL_A_ID, fundedCents: toCents(4500), accountReleases: [{ accountId: BANK_ID, cents: toCents(4500) }] },
    };
    expect(fromCents(getBudgetCountableExpenseCentsForMonth(txSingle, 2026, 11))).toBe(1500);
    expect(fromCents(computeCategorySpentCentsForMonth([txSingle], "Viajes", 2026, 11))).toBe(1500);

    const txInclude: Transaction = { ...txSingle, goalMeta: { ...txSingle.goalMeta!, countInBudget: true } };
    expect(fromCents(getBudgetCountableExpenseCentsForMonth(txInclude, 2026, 11))).toBe(6000);

    const txMsi: Transaction = {
      id: "66666666-6666-4666-8666-666666666666",
      type: "expense", category: "Tecnología", concept: "Laptop MSI", amount: 12000, date: "2026-12-10T12:00:00.000Z", accountId: CARD_ID,
      installments: { months: 12, totalAmount: 12000, firstBillingMonth: "2026-12" },
      goalMeta: { goalId: GOAL_A_ID, fundedCents: toCents(9000), accountReleases: [] },
    };
    // Only excess of 3000 prorated across 12 months => 250/month
    expect(fromCents(getBudgetCountableExpenseCentsForMonth(txMsi, 2026, 11))).toBe(250);
  });

  it("6. goal-slice spendFromGoal with credit card pay_card_now and finalizeGoal surplus transfer/return work end-to-end", () => {
    const accounts = baseAccounts();
    useFinance.setState({
      accounts,
      transactions: [],
      goals: [
        {
          id: GOAL_A_ID, name: "Meta A", target: 10000, saved: 0, emoji: "target", color: "gradient-primary",
          contributions: [],
        },
        {
          id: GOAL_B_ID, name: "Meta B", target: 5000, saved: 1000, emoji: "plane", color: "gradient-primary",
          contributions: [],
        },
      ],
      changeLog: [],
    });

    useFinance.getState().contributeGoal(GOAL_A_ID, 10000, "2026-10-01T12:00:00.000Z", BANK_ID);
    const res = useFinance.getState().spendFromGoal({
      goalId: GOAL_A_ID,
      concept: "Compra con TDC",
      amount: 8800,
      category: "Compras",
      date: "2026-12-20T12:00:00.000Z",
      accountId: CARD_ID,
      creditCardSettlement: "pay_card_now",
      finalizeAfter: true,
      surplusAction: "transfer_to_goal",
      surplusTargetGoalId: GOAL_B_ID,
    });

    expect(res?.txId).toBeTruthy();
    expect(res?.linkedCardPaymentTxId).toBeTruthy();

    const state = useFinance.getState();
    const balances = computeBalances(state.accounts, state.transactions, [], undefined, state.goals);
    // Card charged 8800 and immediately paid 8800 => card debt is 0
    expect(balances[CARD_ID]).toBe(0);
    // Meta B received 1200 surplus with sourceGoalId
    const goalB = state.goals.find((g) => g.id === GOAL_B_ID)!;
    expect(goalB.saved).toBe(2200);
    expect(goalB.contributions?.some((c) => c.sourceGoalId === GOAL_A_ID && c.alreadyDeductedCents === toCents(1200))).toBe(true);
    // Meta A finalized, available = 0
    const goalA = state.goals.find((g) => g.id === GOAL_A_ID)!;
    expect(goalA.finalizedAt).toBeTruthy();
    expect(fromCents(analyzeGoalFundingPool(goalA, state.transactions, state.accounts).availableInGoalCents)).toBe(0);
  });

  it("7. PDF report model and CSV export properly account for goal releases and hideAmounts privacy", () => {
    const accounts = baseAccounts();
    const goal: Goal = { id: GOAL_A_ID, name: "Cámara", target: 5000, saved: 5000, emoji: "camera", color: "gradient-primary", contributions: [] };
    const spendTx: Transaction = {
      id: "66666666-6666-4666-8666-666666666669",
      type: "expense", category: "Compras", concept: "Sony A7", amount: 5000, date: "2026-12-15T12:00:00.000Z", accountId: BANK_ID,
      goalMeta: { goalId: GOAL_A_ID, fundedCents: toCents(5000), accountReleases: [{ accountId: BANK_ID, cents: toCents(5000) }] },
    };

    expect(fromCents(getGoalReleasedCentsForMonth([spendTx], [goal], 2026, 11))).toBe(5000);
    const pdf = buildMonthlyReportModel({ year: 2026, month: 11, transactions: [spendTx], accounts, budgets: [], goals: [goal] });
    // net = 0 income - 5000 expense - (-5000 netSaving) = 0
    expect(pdf.kpis.find((k) => k.label === "Neto")?.value).toContain("0");

    const csv = buildTransactionsCsv([spendTx], accounts, { hideAmounts: false }, [goal]);
    expect(csv).toContain("Meta asociada");
    expect(csv).toContain("Cámara (5000.00)");

    const csvHidden = buildTransactionsCsv([spendTx], accounts, { hideAmounts: true }, [goal]);
    expect(csvHidden).toContain("Cámara (••••)");
  });

  it("8. migrates schema v8 -> v9 stamping achievedAt and validates MCP spend_goal/finalize_goal schemas", async () => {
    const { data, result } = await migrateData(
      {
        _meta: { schemaVersion: 8 },
        goals: [{ id: GOAL_A_ID, name: "Done", target: 1000, saved: 1000 }],
        transactions: [],
      },
      { isNative: false, timestamp: "2026-12-26T12:00:00.000Z" },
    );
    expect(result.success).toBe(true);
    expect(data._meta.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
    expect(data.goals[0].achievedAt).toBe("2026-12-26T12:00:00.000Z");

    expect(spendGoalSchema.safeParse({ goal_id: GOAL_A_ID, concept: "Compra", amount: 500, count_in_budget: false }).success).toBe(true);
    expect(finalizeGoalSchema.safeParse({ goal_id: GOAL_A_ID, surplus_action: "return_to_account", surplus_account_id: BANK_ID }).success).toBe(true);
    expect(createTransactionSchema.safeParse({
      type: "expense", category: "Compras", concept: "Test", amount: 100,
      goal_meta: { goalId: GOAL_A_ID, fundedCents: 10000, accountReleases: [{ accountId: BANK_ID, cents: 10000 }] },
    }).success).toBe(true);
  });

  it("9. (H1 regression) multi-account pay_card_now creates one transfer per origin account without cross-account overdraft", () => {
    const accounts: Account[] = [
      { id: BANK_ID, name: "BBVA Nómina", type: "bank", initialBalance: 17500 },
      { id: CASH_ID, name: "Efectivo Billetera", type: "cash", initialBalance: 2500 },
      { id: CARD_ID, name: "Tarjeta Nu", type: "credit_card", initialBalance: 0, creditCard: { creditLimit: 20000, cutDay: 15, dueDay: 5 } },
    ];
    useFinance.setState({
      accounts,
      transactions: [],
      goals: [
        {
          id: GOAL_A_ID,
          name: "Laptop",
          target: 6000,
          saved: 0,
          emoji: "laptop",
          color: "gradient-primary",
          contributions: [],
        },
      ],
      changeLog: [],
    });

    // Fund $4,000 from BBVA + $2,000 from Efectivo => BBVA 13,500, Efectivo 500
    useFinance.getState().contributeGoal(GOAL_A_ID, 4000, "2026-12-01T12:00:00.000Z", BANK_ID);
    useFinance.getState().contributeGoal(GOAL_A_ID, 2000, "2026-12-02T12:00:00.000Z", CASH_ID);

    // Partial debit spend $2,500 from BBVA => remaining pool: $1,500 BBVA + $2,000 Efectivo
    useFinance.getState().spendFromGoal({
      goalId: GOAL_A_ID,
      concept: "Monitor",
      amount: 2500,
      category: "Compras",
      date: "2026-12-10T12:00:00.000Z",
      accountId: BANK_ID,
    });

    // Remaining $3,500 paid on credit card with pay_card_now
    const res = useFinance.getState().spendFromGoal({
      goalId: GOAL_A_ID,
      concept: "Dock TDC",
      amount: 3500,
      category: "Compras",
      date: "2026-12-20T12:00:00.000Z",
      accountId: CARD_ID,
      creditCardSettlement: "pay_card_now",
      finalizeAfter: true,
    });

    expect(res?.linkedCardPaymentTxIds).toHaveLength(2);
    const state = useFinance.getState();
    const balances = computeBalances(state.accounts, state.transactions, [], undefined, state.goals);
    // Exact per-account reconciliation (no $2,000 BBVA -> Efectivo drift!)
    expect(balances[BANK_ID]).toBe(13500);
    expect(balances[CASH_ID]).toBe(500);
    expect(balances[CARD_ID]).toBe(0);
    const payTransfers = state.transactions.filter((t) => res?.linkedCardPaymentTxIds?.includes(t.id));
    expect(payTransfers.map((t) => ({ from: t.accountId, to: t.transferToAccountId, amount: t.amount }))).toEqual(
      expect.arrayContaining([
        { from: BANK_ID, to: CARD_ID, amount: 1500 },
        { from: CASH_ID, to: CARD_ID, amount: 2000 },
      ]),
    );
  });
});
