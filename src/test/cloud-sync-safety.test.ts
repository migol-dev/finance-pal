import { describe, it, expect, vi, beforeEach } from "vitest";
import type { CloudSyncInput } from "@/services/cloudSync.service";

const {
  mockFrom,
  mockUpsertUserSettings,
  state,
} = vi.hoisted(() => {
  const s = {
    failUpsertTable: null as string | null,
    remoteCounts: {} as Record<string, number>,
    remoteIds: {} as Record<string, string[]>,
    upsertOrder: [] as string[],
    deletedCalls: [] as Array<{ table: string; userId: string; ids: string[] }>,
  };

  const mockFrom = vi.fn((table: string) => ({
    upsert: vi.fn(async () => {
      s.upsertOrder.push(table);
      if (s.failUpsertTable === table) {
        return { error: { message: `Forced error on ${table}` } };
      }
      return { error: null };
    }),
    select: vi.fn((_cols: string, opts?: { count?: string; head?: boolean }) => ({
      eq: vi.fn(async (_col: string, _userId: string) => {
        if (opts?.head) {
          return { count: s.remoteCounts[table] ?? 0, data: null, error: null };
        }
        const ids = (s.remoteIds[table] ?? []).map((id) => ({ id }));
        return { data: ids, error: null };
      }),
    })),
    delete: vi.fn(() => ({
      eq: vi.fn((_col: string, userId: string) => ({
        in: vi.fn(async (_inCol: string, ids: string[]) => {
          s.deletedCalls.push({ table, userId, ids });
          return { error: null };
        }),
      })),
    })),
  }));

  const mockUpsertUserSettings = vi.fn(async () => undefined);
  return { mockFrom, mockUpsertUserSettings, state: s };
});

vi.mock("@/lib/supabase", () => ({
  supabase: { from: mockFrom },
}));

vi.mock("@/services/settings.service", () => ({
  fetchUserSettings: vi.fn(),
  upsertUserSettings: mockUpsertUserSettings,
}));

import { syncAllToCloud } from "@/services/cloudSync.service";

function makeInput(overrides: Partial<CloudSyncInput> = {}): CloudSyncInput {
  return {
    userId: "user-1",
    accounts: [
      {
        id: "acc-1",
        name: "Principal",
        type: "bank",
        initialBalance: 1000,
        currency: "MXN",
      },
    ],
    goalFolders: [
      { id: "folder-1", name: "Vacaciones", color: "#000000", order: 0, createdAt: "2026-12-01T00:00:00Z" },
    ],
    goals: [
      {
        id: "goal-1",
        name: "Viaje",
        target: 5000,
        saved: 500,
        emoji: "",
        color: "#000000",
        folderId: "folder-1",
      },
    ],
    fixedItems: [],
    transactions: [
      {
        id: "tx-1",
        type: "expense",
        category: "Comida",
        concept: "Almuerzo",
        amount: 120,
        date: "2026-12-01",
      },
    ],
    debts: [],
    theme: "dark",
    profile: { name: "Test", currency: "MXN" },
    ...overrides,
  };
}

describe("F2.4 — Atomic cloudSync safety & empty-state guard", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    state.failUpsertTable = null;
    state.remoteCounts = {};
    state.remoteIds = {};
    state.upsertOrder = [];
    state.deletedCalls = [];
  });

  it("aborta cuando el estado local esta vacio y existen registros remotos sin forceEmptySync", async () => {
    state.remoteCounts = { accounts: 2 };
    const result = await syncAllToCloud(
      makeInput({
        accounts: [],
        goalFolders: [],
        goals: [],
        fixedItems: [],
        transactions: [],
        debts: [],
      }),
    );

    expect(result.abortedEmptyLocal).toBe(true);
    expect(result.syncedCount).toBe(0);
    expect(result.errors[0]?.entity).toBe("empty_local_guard");
    expect(state.deletedCalls).toHaveLength(0);
    expect(mockUpsertUserSettings).not.toHaveBeenCalled();
  });

  it("NO ejecuta poda remota cuando ocurre un error parcial durante Phase 1 upsert", async () => {
    state.failUpsertTable = "transactions";
    state.remoteIds = {
      transactions: ["tx-1", "tx-stale"],
      accounts: ["acc-1", "acc-stale"],
    };

    const result = await syncAllToCloud(makeInput());

    expect(result.errors.some((e) => e.entity === "transactions")).toBe(true);
    expect(state.deletedCalls).toHaveLength(0);
    expect(result.prunedCount).toBe(0);
  });

  it("respeta orden FK en upsert y poda IDs obsoletos scoped por user_id cuando Fase 1 tiene 0 errores", async () => {
    state.remoteIds = {
      accounts: ["acc-1", "acc-stale"],
      goal_folders: ["folder-1"],
      goals: ["goal-1", "goal-stale"],
      transactions: ["tx-1", "tx-stale"],
      fixed_items: [],
      debts: [],
      debt_payments: [],
    };

    const result = await syncAllToCloud(makeInput());

    expect(result.errors).toHaveLength(0);
    expect(state.upsertOrder.indexOf("goal_folders")).toBeLessThan(
      state.upsertOrder.indexOf("goals"),
    );
    expect(state.upsertOrder.indexOf("accounts")).toBeLessThan(
      state.upsertOrder.indexOf("transactions"),
    );
    expect(result.prunedCount).toBe(3);
    expect(state.deletedCalls).toEqual([
      { table: "transactions", userId: "user-1", ids: ["tx-stale"] },
      { table: "goals", userId: "user-1", ids: ["goal-stale"] },
      { table: "accounts", userId: "user-1", ids: ["acc-stale"] },
    ]);
  });

  it("permite sincronizacion vacia explicita cuando forceEmptySync es true", async () => {
    state.remoteCounts = { accounts: 1 };
    state.remoteIds = { accounts: ["acc-old"] };

    const result = await syncAllToCloud(
      makeInput({
        accounts: [],
        goalFolders: [],
        goals: [],
        fixedItems: [],
        transactions: [],
        debts: [],
        forceEmptySync: true,
      }),
    );

    expect(result.abortedEmptyLocal).toBeUndefined();
    expect(result.errors).toHaveLength(0);
    expect(result.prunedCount).toBe(1);
    expect(state.deletedCalls).toEqual([
      { table: "accounts", userId: "user-1", ids: ["acc-old"] },
    ]);
  });
});
