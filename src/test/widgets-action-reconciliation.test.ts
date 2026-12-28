import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  clearProcessedWidgetActionIds,
  reconcilePendingWidgetActions,
  type PendingWidgetAction,
} from "@/lib/widgets";
import type { Account, FixedItem } from "@/lib/finance";

const ACCOUNTS: Account[] = [
  { id: "bank-1", name: "BBVA", type: "bank", initialBalance: 5000 },
  {
    id: "cc-1",
    name: "Nu",
    type: "credit_card",
    initialBalance: 0,
    creditCard: { creditLimit: 20000, cutDay: 15, dueDay: 30, last4: "1234" },
  },
  {
    id: "inv-1",
    name: "Cajita Nu",
    type: "investment",
    initialBalance: 10000,
    investment: { annualRatePct: 12, liquidity: "instant", compounding: "daily" },
  },
];

const FIXED_ITEMS: FixedItem[] = [
  {
    id: "fix-1",
    type: "expense_fixed",
    category: "Hogar",
    concept: "Internet",
    amount: 599,
    frequency: "monthly",
    active: true,
    startDate: "2026-01-01",
    endDate: "2027-12-31",
    priority: "medium",
    payDay: 15,
    accountId: "bank-1",
    paymentMethod: "transfer",
  },
];

describe("reconcilePendingWidgetActions", () => {
  beforeEach(() => {
    clearProcessedWidgetActionIds();
  });

  it("applies all 4 pending action kinds and deduplicates replays", async () => {
    const addTx = vi.fn().mockResolvedValue("tx-new");
    const contributeGoal = vi.fn().mockResolvedValue(undefined);
    const updateAccount = vi.fn().mockResolvedValue(undefined);

    const actions: PendingWidgetAction[] = [
      {
        actionId: "act-1",
        createdAt: "2026-12-10T12:00:00.000Z",
        kind: "create_transaction",
        payload: {
          type: "expense",
          amountCents: 600000,
          concept: "Laptop",
          category: "Tecnología",
          accountId: "cc-1",
          installmentMonths: 6,
        },
      },
      {
        actionId: "act-2",
        createdAt: "2026-12-10T12:05:00.000Z",
        kind: "contribute_goal",
        payload: { goalId: "goal-1", amountCents: 50000, accountId: "bank-1" },
      },
      {
        actionId: "act-3",
        createdAt: "2026-12-15T08:00:00.000Z",
        kind: "record_fixed_item",
        payload: { fixedId: "fix-1", dueISO: "2026-12-15" },
      },
      {
        actionId: "act-4",
        createdAt: "2026-12-15T09:00:00.000Z",
        kind: "credit_investment_yield",
        payload: { accountId: "inv-1", amountCents: 12345 },
      },
    ];

    const first = await reconcilePendingWidgetActions(actions, {
      accounts: ACCOUNTS,
      fixedItems: FIXED_ITEMS,
      addTx,
      contributeGoal,
      updateAccount,
    });

    expect(first.appliedCount).toBe(4);
    expect(first.failedIds).toHaveLength(0);
    expect(first.processedIds).toEqual(["act-1", "act-2", "act-3", "act-4"]);

    expect(addTx).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "expense",
        amount: 6000,
        accountId: "cc-1",
        installments: expect.objectContaining({ months: 6, firstBillingMonth: "2026-12" }),
      }),
    );
    expect(contributeGoal).toHaveBeenCalledWith("goal-1", 500, "2026-12-10T12:05:00.000Z", "bank-1");
    expect(addTx).toHaveBeenCalledWith(
      expect.objectContaining({ type: "expense", fixedId: "fix-1", amount: 599 }),
    );
    expect(addTx).toHaveBeenCalledWith(
      expect.objectContaining({ type: "income", category: "Rendimientos", amount: 123.45, isYield: true }),
    );
    expect(updateAccount).toHaveBeenCalledWith(
      "inv-1",
      expect.objectContaining({
        investment: expect.objectContaining({ lastYieldCreditedAt: "2026-12-15T09:00:00.000Z" }),
      }),
    );

    // Replay must be idempotent
    const replay = await reconcilePendingWidgetActions(actions, {
      accounts: ACCOUNTS,
      fixedItems: FIXED_ITEMS,
      addTx,
      contributeGoal,
      updateAccount,
    });

    expect(replay.appliedCount).toBe(0);
    expect(replay.skippedCount).toBe(4);
    expect(addTx).toHaveBeenCalledTimes(3);
    expect(contributeGoal).toHaveBeenCalledTimes(1);
  });
});
