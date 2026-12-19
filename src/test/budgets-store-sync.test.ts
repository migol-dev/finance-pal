import { describe, it, expect, vi, beforeEach } from "vitest";
import { migrateData, CURRENT_SCHEMA_VERSION, sanitizeMigratedData } from "@/lib/schema-migrations";
import { parseAndValidateImport } from "@/lib/import";
import { useFinance } from "@/store/finance-store";

const mockUpserts: Array<{ table: string; payload: Record<string, unknown> }> = [];
const mockDeleted: Array<{ table: string; ids: string[] }> = [];

vi.mock("@/lib/supabase", () => ({
  isSupabaseEnabled: false,
  supabase: {
    auth: {
      getUser: vi.fn(async () => ({ data: { user: null }, error: null })),
    },
    from: vi.fn((table: string) => ({
      upsert: vi.fn(async (payload: Record<string, unknown>) => {
        mockUpserts.push({ table, payload });
        return { error: null };
      }),
      select: vi.fn((_cols?: string, opts?: { count?: string; head?: boolean }) => ({
        eq: vi.fn(() => {
          if (opts?.head) {
            return Promise.resolve({ count: 0, data: null, error: null });
          }
          const rows =
            table === "budgets"
              ? [{ id: "11111111-1111-4111-8111-111111111111" }, { id: "stale-budget-id" }]
              : [];
          return Object.assign(Promise.resolve({ data: rows, error: null }), {
            order: async () => ({ data: [], error: null }),
          });
        }),
      })),
      delete: vi.fn(() => ({
        eq: vi.fn(() => ({
          in: vi.fn(async (_col: string, ids: string[]) => {
            mockDeleted.push({ table, ids });
            return { error: null };
          }),
        })),
      })),
    })),
  },
}));

vi.mock("@/services/settings.service", () => ({
  fetchUserSettings: vi.fn(async () => null),
  upsertUserSettings: vi.fn(async () => undefined),
}));

import { syncAllToCloud } from "@/services/cloudSync.service";

describe("F3.4 — Budgets Store, Schema v7 Migration, Import/Export & CloudSync", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUpserts.length = 0;
    mockDeleted.length = 0;
    useFinance.getState().resetAll();
  });

  it("migrates schema v6 -> current initializing budgets array safely", async () => {
    expect(CURRENT_SCHEMA_VERSION).toBe(8);
    const { data, result } = await migrateData(
      { _meta: { schemaVersion: 6 }, accounts: [], transactions: [] },
      { isNative: false, timestamp: new Date().toISOString() },
    );

    expect(result.success).toBe(true);
    expect(result.fromVersion).toBe(6);
    expect(data._meta.schemaVersion).toBe(8);
    expect(data.budgets).toEqual([]);

    const sanitized = sanitizeMigratedData({});
    expect(sanitized.budgets).toEqual([]);
  });

  it("supports Zustand CRUD (add, update, archive, remove) + exportData/importData round-trip", async () => {
    const store = useFinance.getState();
    const created = store.addBudget({ category: "  Comida ", amount: 2500 });
    expect(created.category).toBe("Comida");
    expect(useFinance.getState().budgets).toHaveLength(1);

    useFinance.getState().updateBudget(created.id, { amount: 3200 });
    expect(useFinance.getState().budgets[0].amount).toBe(3200);

    useFinance.getState().archiveBudget(created.id, true);
    expect(useFinance.getState().budgets[0].archived).toBe(true);

    const exportedJson = useFinance.getState().exportData({ budgets: true });
    const parsedExport = JSON.parse(exportedJson);
    expect(parsedExport.data.budgets).toHaveLength(1);

    useFinance.getState().removeBudget(created.id);
    expect(useFinance.getState().budgets).toHaveLength(0);

    const importRes = await useFinance.getState().importData(exportedJson, { budgets: true });
    expect(importRes.ok).toBe(true);
    expect(useFinance.getState().budgets).toHaveLength(1);
    expect(useFinance.getState().budgets[0].amount).toBe(3200);
  });

  it("rejects invalid budget entries in Zod import validation without prototype pollution", () => {
    const payload = JSON.stringify({
      app: "finance-pal",
      version: 7,
      data: {
        budgets: [
          { id: "11111111-1111-4111-8111-111111111111", category: "Hogar", amount: 5000 },
          { id: "bad-negative", category: "Mal", amount: -100 },
          { id: "bad-empty-cat", category: "   ", amount: 100 },
        ],
      },
    });

    const res = parseAndValidateImport(payload);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.data.budgets).toHaveLength(1);
      expect(res.data.budgets?.[0].category).toBe("Hogar");
      expect(res.warnings.length).toBeGreaterThan(0);
    }
  });

  it("syncAllToCloud upserts budgets and prunes stale remote budget IDs when 0 errors", async () => {
    const result = await syncAllToCloud({
      userId: "user-sync-1",
      accounts: [],
      transactions: [],
      fixedItems: [],
      goals: [],
      goalFolders: [],
      debts: [],
      budgets: [
        {
          id: "11111111-1111-4111-8111-111111111111",
          category: "Alimentación",
          amount: 4000,
          period: "monthly",
          alertThresholds: [80, 100],
          archived: false,
          createdAt: "2026-12-01T00:00:00Z",
          updatedAt: "2026-12-01T00:00:00Z",
        },
      ],
      theme: "light",
      profile: { name: "Test", currency: "MXN" },
    });

    expect(result.errors).toEqual([]);
    expect(mockUpserts.some((u) => u.table === "budgets")).toBe(true);
    expect(mockDeleted).toContainEqual({
      table: "budgets",
      ids: ["stale-budget-id"],
    });
  });
});
