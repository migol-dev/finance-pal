import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  clearProcessedWidgetActionIds,
  reconcilePendingWidgetActions,
  type WidgetActionHandlers,
} from "@/lib/widgets/reconcile-actions";
import type { PendingWidgetAction } from "@/lib/widgets/types";
import type { Account, Transaction } from "@/lib/finance";

const CASH_ACC: Account = {
  id: "acc-cash",
  name: "Efectivo",
  type: "cash",
  initialBalance: 1000,
};

const BANK_ACC: Account = {
  id: "acc-bank",
  name: "Débito",
  type: "bank",
  initialBalance: 5000,
};

describe("widgets background and silent sync reconciliation", () => {
  beforeEach(() => {
    localStorage.clear();
    clearProcessedWidgetActionIds();
  });

  it("mirrors a syncedToCloud transaction locally without re-POSTing to addTx", async () => {
    const addTx = vi.fn(async () => "tx-should-not-post");
    const mirrorSyncedTx = vi.fn();
    const handlers: WidgetActionHandlers = {
      accounts: [CASH_ACC, BANK_ACC],
      fixedItems: [],
      addTx,
      mirrorSyncedTx,
      contributeGoal: vi.fn(async () => {}),
      updateAccount: vi.fn(async () => {}),
    };

    const action: PendingWidgetAction = {
      actionId: "act-123",
      createdAt: "2027-01-01T12:00:00Z",
      kind: "create_transaction",
      syncedToCloud: true,
      payload: {
        txId: "tx-det-123",
        type: "expense",
        amountCents: 6500,
        concept: "Café",
        category: "Alimentación",
        accountId: "acc-cash",
        paymentMethod: "cash",
      },
    };

    const res = await reconcilePendingWidgetActions([action], handlers);
    expect(res.appliedCount).toBe(1);
    expect(res.processedIds).toEqual(["act-123"]);
    expect(res.failedIds).toEqual([]);
    expect(addTx).not.toHaveBeenCalled();
    expect(mirrorSyncedTx).toHaveBeenCalledTimes(1);
    const mirrored = mirrorSyncedTx.mock.calls[0][0] as Transaction;
    expect(mirrored.id).toBe("tx-det-123");
    expect(mirrored.amount).toBe(65);
    expect(mirrored.concept).toBe("Café");
    expect(mirrored.paymentMethod).toBe("cash");
  });

  it("uploads unsynced widget transaction with deterministic txId silently via addTx", async () => {
    const addTx = vi.fn(async (tx: Omit<Transaction, "id"> & { id?: string }) => tx.id ?? "fallback");
    const handlers: WidgetActionHandlers = {
      accounts: [CASH_ACC, BANK_ACC],
      fixedItems: [],
      addTx,
      mirrorSyncedTx: vi.fn(),
      contributeGoal: vi.fn(async () => {}),
      updateAccount: vi.fn(async () => {}),
    };

    const action: PendingWidgetAction = {
      actionId: "act-456",
      createdAt: "2027-01-01T12:05:00Z",
      kind: "create_transaction",
      syncedToCloud: false,
      payload: {
        txId: "tx-det-456",
        type: "expense",
        amountCents: 12000,
        concept: "Transporte",
        category: "Transporte",
        accountId: "acc-bank",
        paymentMethod: "card",
      },
    };

    const res = await reconcilePendingWidgetActions([action], handlers);
    expect(res.appliedCount).toBe(1);
    expect(addTx).toHaveBeenCalledTimes(1);
    expect(addTx.mock.calls[0][0].id).toBe("tx-det-456");

    // Replaying the same actionId is strictly idempotent
    const res2 = await reconcilePendingWidgetActions([action], handlers);
    expect(res2.appliedCount).toBe(0);
    expect(res2.skippedCount).toBe(1);
    expect(res2.processedIds).toEqual(["act-456"]);
    expect(addTx).toHaveBeenCalledTimes(1);
  });

  it("falls back to actionId as deterministic txId when payload.txId is omitted", async () => {
    const addTx = vi.fn(async (tx: Omit<Transaction, "id"> & { id?: string }) => tx.id ?? "fallback");
    const handlers: WidgetActionHandlers = {
      accounts: [CASH_ACC],
      fixedItems: [],
      addTx,
      contributeGoal: vi.fn(async () => {}),
      updateAccount: vi.fn(async () => {}),
    };

    await reconcilePendingWidgetActions(
      [
        {
          actionId: "act-fallback-789",
          createdAt: "2027-01-01T12:10:00Z",
          kind: "create_transaction",
          payload: {
            type: "income",
            amountCents: 50000,
            concept: "Venta",
            category: "Negocio / Ventas",
            accountId: "acc-cash",
          },
        },
      ],
      handlers,
    );

    expect(addTx).toHaveBeenCalledTimes(1);
    expect(addTx.mock.calls[0][0].id).toBe("act-fallback-789");
    expect(addTx.mock.calls[0][0].amount).toBe(500);
  });

  it("defers transfer and record_fixed_item actions without acknowledging when required entities are empty", async () => {
    const addTx = vi.fn(async () => "tx-should-defer");
    const handlers: WidgetActionHandlers = {
      accounts: [],
      fixedItems: [],
      addTx,
      contributeGoal: vi.fn(async () => {}),
      updateAccount: vi.fn(async () => {}),
    };

    const res = await reconcilePendingWidgetActions(
      [
        {
          actionId: "act-transfer-unhydrated",
          createdAt: "2027-01-01T12:15:00Z",
          kind: "create_transaction",
          payload: {
            type: "transfer",
            amountCents: 25000,
            concept: "Traspaso",
            category: "Traspaso",
            accountId: "acc-bank",
            transferToAccountId: "acc-cash",
          },
        },
        {
          actionId: "act-fixed-unhydrated",
          createdAt: "2027-01-01T12:16:00Z",
          kind: "record_fixed_item",
          payload: {
            fixedId: "fix-rent",
            dueISO: "2027-01-01",
          },
        },
      ],
      handlers,
    );

    expect(addTx).not.toHaveBeenCalled();
    expect(res.appliedCount).toBe(0);
    expect(res.skippedCount).toBe(2);
    expect(res.processedIds).toEqual([]);
    expect(res.failedIds).toEqual([]);
  });
});
