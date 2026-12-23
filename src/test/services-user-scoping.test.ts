import { beforeEach, describe, expect, it, vi } from "vitest";

interface RecordedOp {
  table: string;
  method: string;
  args: unknown[];
}

const recorded = vi.hoisted(() => ({
  ops: [] as RecordedOp[],
  from: vi.fn(),
}));

vi.mock("@/lib/supabase", () => ({
  supabase: {
    from: recorded.from,
  },
}));

import {
  updateAccount,
  deleteAccount,
} from "@/services/accounts.service";
import {
  updateTransaction,
  deleteTransaction,
} from "@/services/transactions.service";
import {
  updateGoal,
  deleteGoal,
  addGoalContribution,
} from "@/services/goals.service";
import {
  updateGoalFolder,
  deleteGoalFolder,
  reorderGoalFolders,
} from "@/services/goalFolders.service";
import {
  updateFixedItem,
  deleteFixedItem,
  toggleFixedItemActive,
} from "@/services/fixedItems.service";
import {
  updateDebt,
  deleteDebt,
  deleteDebtPayment,
  insertDebtPayment,
} from "@/services/debts.service";
import {
  updateBudget,
  deleteBudget,
} from "@/services/budgets.service";
import {
  updateMcpGrantPermissions,
  revokeMcpGrant,
  revokeAllMcpGrants,
} from "@/services/mcpConnectors.service";

const USER_ID = "user-a";
const OTHER_ID = "record-of-user-b";

interface QueryBuilder {
  [method: string]: unknown;
  eq: (col: string, val: unknown) => QueryBuilder;
  single: () => Promise<unknown>;
  maybeSingle: () => Promise<unknown>;
  then: (
    onFulfilled?: (value: { data: null; error: null }) => unknown,
    onRejected?: (reason: unknown) => unknown,
  ) => Promise<unknown>;
}

function createBuilder(table: string): QueryBuilder {
  const builder = {} as QueryBuilder;

  const chainMethod = (method: string) => (...args: unknown[]) => {
    recorded.ops.push({ table, method, args });
    return builder;
  };

  for (const method of ["update", "delete", "select", "upsert", "insert", "order", "in", "is", "lt", "neq", "gte"]) {
    builder[method] = chainMethod(method);
  }
  builder.eq = (col: string, val: unknown) => {
    recorded.ops.push({ table, method: "eq", args: [col, val] });
    return builder;
  };
  builder.single = async () => {
    recorded.ops.push({ table, method: "single", args: [] });
    return {
      data: { saved: 100, contributions: [] },
      error: null,
    };
  };
  builder.maybeSingle = async () => {
    recorded.ops.push({ table, method: "maybeSingle", args: [] });
    return { data: null, error: null };
  };
  builder.then = (onFulfilled, onRejected) =>
    Promise.resolve({ data: null, error: null }).then(onFulfilled, onRejected);

  return builder;
}

function resetRecordedOps() {
  recorded.ops.length = 0;
}

function eqArgs(table: string): Array<[unknown, unknown]> {
  return recorded.ops
    .filter((op) => op.table === table && op.method === "eq")
    .map((op) => [op.args[0], op.args[1]] as [unknown, unknown]);
}

function expectScopedByUserAndId(table: string, id: string) {
  const eqs = eqArgs(table);
  expect(eqs).toContainEqual(["id", id]);
  expect(eqs).toContainEqual(["user_id", USER_ID]);
}

beforeEach(() => {
  vi.clearAllMocks();
  resetRecordedOps();
  recorded.from.mockImplementation((table: string) => createBuilder(table));
});

describe("SEC-005 — service mutations are always scoped by user_id", () => {
  it("scopes transaction and account update/delete by id and user_id", async () => {
    await updateTransaction(USER_ID, OTHER_ID, { concept: "x" });
    expectScopedByUserAndId("transactions", OTHER_ID);

    resetRecordedOps();
    await deleteTransaction(USER_ID, OTHER_ID);
    expectScopedByUserAndId("transactions", OTHER_ID);

    resetRecordedOps();
    await updateAccount(USER_ID, OTHER_ID, { name: "x" });
    expectScopedByUserAndId("accounts", OTHER_ID);

    resetRecordedOps();
    await deleteAccount(USER_ID, OTHER_ID);
    expectScopedByUserAndId("accounts", OTHER_ID);
  });

  it("scopes goal and goal folder update/delete/contribution writes by user_id", async () => {
    await updateGoal(USER_ID, OTHER_ID, { name: "x" });
    expectScopedByUserAndId("goals", OTHER_ID);

    resetRecordedOps();
    await deleteGoal(USER_ID, OTHER_ID);
    expectScopedByUserAndId("goals", OTHER_ID);

    resetRecordedOps();
    await addGoalContribution(USER_ID, OTHER_ID, { amount: 10 });
    expectScopedByUserAndId("goals", OTHER_ID);
    expect(recorded.ops.some((op) => op.table === "goals" && op.method === "select")).toBe(true);

    resetRecordedOps();
    await updateGoalFolder(USER_ID, OTHER_ID, { name: "x" });
    expectScopedByUserAndId("goal_folders", OTHER_ID);

    resetRecordedOps();
    await deleteGoalFolder(USER_ID, OTHER_ID);
    expectScopedByUserAndId("goal_folders", OTHER_ID);
  });

  it("scopes fixed item and debt mutations by user_id", async () => {
    await updateFixedItem(USER_ID, OTHER_ID, { concept: "x" });
    expectScopedByUserAndId("fixed_items", OTHER_ID);

    resetRecordedOps();
    await deleteFixedItem(USER_ID, OTHER_ID);
    expectScopedByUserAndId("fixed_items", OTHER_ID);

    resetRecordedOps();
    await toggleFixedItemActive(USER_ID, OTHER_ID, false);
    expectScopedByUserAndId("fixed_items", OTHER_ID);

    resetRecordedOps();
    await updateDebt(USER_ID, OTHER_ID, { person: "x" });
    expectScopedByUserAndId("debts", OTHER_ID);

    resetRecordedOps();
    await deleteDebt(USER_ID, OTHER_ID);
    expectScopedByUserAndId("debts", OTHER_ID);

    resetRecordedOps();
    await deleteDebtPayment(USER_ID, OTHER_ID);
    expectScopedByUserAndId("debt_payments", OTHER_ID);
  });

  it("scopes budget and MCP connector mutations by user_id", async () => {
    await updateBudget(USER_ID, OTHER_ID, { amount: 10 });
    expectScopedByUserAndId("budgets", OTHER_ID);

    resetRecordedOps();
    await deleteBudget(USER_ID, OTHER_ID);
    expectScopedByUserAndId("budgets", OTHER_ID);

    resetRecordedOps();
    await updateMcpGrantPermissions(OTHER_ID, USER_ID, { read_only: true });
    expectScopedByUserAndId("mcp_oauth_grants", OTHER_ID);

    resetRecordedOps();
    await revokeMcpGrant(OTHER_ID, USER_ID);
    expectScopedByUserAndId("mcp_oauth_grants", OTHER_ID);

    resetRecordedOps();
    await revokeAllMcpGrants(USER_ID);
    expect(eqArgs("mcp_oauth_grants")).toContainEqual(["user_id", USER_ID]);
  });

  it("stamps user_id on upsert payloads (debt payments and folder reorder)", async () => {
    await insertDebtPayment(USER_ID, OTHER_ID, {
      id: "payment-1",
      amount: 25,
      date: "2026-12-01",
    });
    const paymentUpsert = recorded.ops.find(
      (op) => op.table === "debt_payments" && op.method === "upsert",
    );
    expect(paymentUpsert?.args[0]).toMatchObject({ user_id: USER_ID });

    resetRecordedOps();
    await reorderGoalFolders(USER_ID, [
      { id: "folder-1", name: "A", color: "#000", order: 0, createdAt: "2026-12-01T00:00:00Z" },
    ]);
    const folderUpsert = recorded.ops.find(
      (op) => op.table === "goal_folders" && op.method === "upsert",
    );
    expect(folderUpsert?.args[0]).toEqual([
      expect.objectContaining({ id: "folder-1", user_id: USER_ID }),
    ]);
  });
});
