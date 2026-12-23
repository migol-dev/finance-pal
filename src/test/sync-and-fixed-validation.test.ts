import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi, beforeEach } from "vitest";
import { create } from "zustand";

const supabaseMock = vi.hoisted(() => ({
  getSession: vi.fn(),
  upsertCalls: [] as Array<{ table: string; rows: unknown[] }>,
  deleteCalls: [] as Array<{ table: string; ids: string[] }>,
  failTables: new Map<string, { message: string; status?: number }>(),
  from: vi.fn(),
}));

vi.mock("@/lib/supabase", () => ({
  isSupabaseEnabled: true,
  supabase: {
    auth: {
      getSession: supabaseMock.getSession,
    },
    from: supabaseMock.from,
  },
}));

vi.mock("@/lib/rate-limiter", () => ({
  rateLimiter: {
    checkLimit: vi.fn().mockResolvedValue({ allowed: true }),
  },
  getClientIdentifier: vi.fn().mockReturnValue("test-client"),
}));

import { DELETE_ORDER, UPSERT_ORDER, processSyncQueue } from "@/lib/sync-engine";
import { useSyncStore } from "@/store/sync-store";
import { createFixedSlice, type FixedSlice } from "@/store/slices/fixed-slice";
import { importAccountSchema, importDebtSchema, importTransactionSchema } from "@/lib/import/schemas";
import { sanitizeDebt } from "@/lib/sanitizers";
import type { ChangeLogEntry, Transaction } from "@/lib/finance";

const ROOT = path.resolve(__dirname, "../..");

function buildFixedTestStore() {
  return create<FixedSlice & { transactions: Transaction[]; changeLog: ChangeLogEntry[] }>()(
    (set, get, api) => ({
      transactions: [],
      changeLog: [],
      ...createFixedSlice(set, get, api),
    }),
  );
}

describe("CP-S02 — SQL view hardening, Zod fixed/sync validation & import safety", () => {
  beforeEach(() => {
    supabaseMock.upsertCalls.length = 0;
    supabaseMock.deleteCalls.length = 0;
    supabaseMock.failTables.clear();
    supabaseMock.getSession.mockResolvedValue({
      data: { session: { user: { id: "11111111-1111-4111-8111-111111111111" } } },
    });
    supabaseMock.from.mockImplementation((table: string) => ({
      upsert: async (rows: unknown[]) => {
        supabaseMock.upsertCalls.push({ table, rows });
        const err = supabaseMock.failTables.get(table);
        return { error: err ?? null };
      },
      delete: () => ({
        eq: () => ({
          in: async (_col: string, ids: string[]) => {
            supabaseMock.deleteCalls.push({ table, ids });
            const err = supabaseMock.failTables.get(table);
            return { error: err ?? null };
          },
        }),
      }),
    }));
    useSyncStore.getState().clearQueue();
    useSyncStore.setState({ isSyncing: false });
  });

  it("hardens public.debt_payments_safe in migration and schema.sql without policies on views (SEC-M05-01)", () => {
    const migrationSql = readFileSync(
      path.join(ROOT, "supabase/migrations/20261224000000_harden_debt_payments_safe_view.sql"),
      "utf8",
    );
    const schemaSql = readFileSync(path.join(ROOT, "supabase/schema.sql"), "utf8");

    for (const sql of [migrationSql, schemaSql]) {
      expect(sql).toMatch(/CREATE VIEW (?:public\.)?debt_payments_safe\s+WITH \(security_invoker = true, security_barrier = true\)/i);
      expect(sql).toMatch(/REVOKE ALL ON (?:public\.)?debt_payments_safe FROM PUBLIC, anon;/i);
      expect(sql).toMatch(/GRANT SELECT ON (?:public\.)?debt_payments_safe TO authenticated;/i);
      expect(sql).not.toMatch(/CREATE POLICY\s+"[^"]+"\s+ON\s+(?:public\.)?(?:accounts_safe|transactions_safe|debt_payments_safe)/i);
      expect(sql).not.toMatch(/WITH SECURITY BARRIER;/i);
    }
  });

  it("validates FixedItem mutations via Zod in fixed-slice (FUNC-M03-01)", () => {
    const store = buildFixedTestStore();

    expect(() =>
      store.getState().addFixed({
        type: "expense_fixed",
        category: "Servicios",
        concept: "",
        amount: -50,
        frequency: "monthly",
        active: true,
        startDate: "2026-01-01",
        endDate: "2027-01-01",
        priority: "medium",
      }),
    ).toThrow();
    expect(store.getState().fixedItems).toHaveLength(0);

    store.getState().addFixed({
      type: "expense_fixed",
      category: "Servicios",
      concept: "Internet",
      amount: 599,
      frequency: "monthly",
      active: true,
      payDay: 15,
      startDate: "2026-01-01",
      endDate: "2027-01-01",
      priority: "high",
    });
    expect(store.getState().fixedItems).toHaveLength(1);
    const id = store.getState().fixedItems[0].id;

    expect(() => store.getState().updateFixed(id, { amount: 0 })).toThrow();
    expect(store.getState().fixedItems[0].amount).toBe(599);
  });

  it("processes sync queue in FK-safe order, validates payloads and moves failures to failedQueue (FUNC-M01-02)", async () => {
    const accId = "22222222-2222-4222-8222-222222222222";
    const txId = "33333333-3333-4333-8333-333333333333";
    const badId = "44444444-4444-4444-8444-444444444444";
    const delTxId = "55555555-5555-4555-8555-555555555555";
    const delAccId = "66666666-6666-4666-8666-666666666666";

    // Intentionally enqueue child before parent
    useSyncStore.getState().addMutation({
      table: "transactions",
      action: "INSERT",
      recordId: txId,
      payload: { type: "expense", category: "Comida", concept: "Tacos", amount: 150, date: "2026-12-20", accountId: accId },
    });
    useSyncStore.getState().addMutation({
      table: "accounts",
      action: "INSERT",
      recordId: accId,
      payload: { name: "Débito", type: "bank", initialBalance: 1000 },
    });
    // Invalid payload must not block valid rows and must end up in failedQueue
    useSyncStore.getState().addMutation({
      table: "accounts",
      action: "INSERT",
      recordId: badId,
      payload: { name: "", type: "invalid_type" },
    });
    // Deletes must run child -> parent
    useSyncStore.getState().addMutation({ table: "accounts", action: "DELETE", recordId: delAccId });
    useSyncStore.getState().addMutation({ table: "transactions", action: "DELETE", recordId: delTxId });

    await processSyncQueue();

    expect(UPSERT_ORDER.indexOf("accounts")).toBeLessThan(UPSERT_ORDER.indexOf("transactions"));
    expect(DELETE_ORDER.indexOf("transactions")).toBeLessThan(DELETE_ORDER.indexOf("accounts"));
    expect(supabaseMock.upsertCalls.map((c) => c.table)).toEqual(["accounts", "transactions"]);
    expect(supabaseMock.deleteCalls.map((c) => c.table)).toEqual(["transactions", "accounts"]);
    expect(useSyncStore.getState().syncQueue).toHaveLength(0);
    expect(useSyncStore.getState().failedQueue.some((m) => m.recordId === badId)).toBe(true);

    // Non-transient 400 error goes directly to failedQueue (never silently dropped)
    const errId = "77777777-7777-4777-8777-777777777777";
    supabaseMock.failTables.set("budgets", { message: "bad request", status: 400 });
    useSyncStore.getState().addMutation({
      table: "budgets",
      action: "INSERT",
      recordId: errId,
      payload: { category: "Comida", amount: 500 },
    });

    await processSyncQueue();
    expect(useSyncStore.getState().syncQueue).toHaveLength(0);
    expect(useSyncStore.getState().failedQueue.some((m) => m.recordId === errId)).toBe(true);
  });

  it("strips harmless extra fields on import and preserves externalPayee, receipt and debt type (FUNC-M05-02)", () => {
    const accRes = importAccountSchema.safeParse({
      id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      name: "BBVA",
      type: "bank",
      initialBalance: 500,
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-02T00:00:00.000Z",
    });
    expect(accRes.success).toBe(true);

    const txRes = importTransactionSchema.safeParse({
      id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
      type: "expense",
      category: "Comida",
      concept: "Café",
      amount: 65,
      date: "2026-12-20",
      createdAt: "2026-12-20T10:00:00.000Z",
    });
    expect(txRes.success).toBe(true);

    const debtRes = importDebtSchema.safeParse({
      id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
      person: "Ana",
      concept: "Préstamo",
      amount: 1000,
      payments: [
        {
          id: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
          date: "2026-12-21",
          amount: 250,
          externalPayee: { name: "Ana", bank: "Nu" },
          receipt: "https://example.com/recibo.png",
        },
      ],
    });
    expect(debtRes.success).toBe(true);
    if (debtRes.success) {
      expect(debtRes.data.payments?.[0].externalPayee).toEqual({ name: "Ana", bank: "Nu" });
      expect(debtRes.data.payments?.[0].receipt).toBe("https://example.com/recibo.png");
    }

    const sanitized = sanitizeDebt({
      id: "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",
      person: "Luis",
      concept: "Cena",
      amount: 400,
      date: "2026-12-20",
      type: "me_deben",
      payments: [],
    });
    expect(sanitized?.type).toBe("me_deben");
  });

  it("never wipes local data on DataConflictDialog download error/finally and guards refreshSession offline (LOG-M01-01, LOG-M01-02)", () => {
    const dialogSrc = readFileSync(path.join(ROOT, "src/components/app/DataConflictDialog.tsx"), "utf8");
    const appSrc = readFileSync(path.join(ROOT, "src/App.tsx"), "utf8");
    const authSrc = readFileSync(path.join(ROOT, "src/context/AuthContext.tsx"), "utf8");

    // LOG-M01-01: onDownload only runs on success path, never in finally; App.tsx does not wipe state onDownload
    expect(dialogSrc).toContain("downloadAllFromCloud");
    expect(dialogSrc).toContain("applyCloudSnapshotToStore");
    expect(dialogSrc).not.toMatch(/finally\s*\{[\s\S]*onDownload\s*\(/);
    expect(appSrc).not.toMatch(/onDownload=\{\(\)\s*=>\s*\{[\s\S]*fixedItems:\s*\[\]/);

    // LOG-M01-02: refreshSession classifies terminal auth errors before signing out
    expect(authSrc).toMatch(/isTerminalRefreshError|isTerminalAuthError|invalid_grant|refresh_token_not_found/);
  });
});
