import { describe, it, expect, vi, beforeEach } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, act } from "@testing-library/react";
import React from "react";

const hoisted = vi.hoisted(() => ({
  eqCalls: [] as Array<{ op: string; col: string; val: string }>,
  upsertPayloads: [] as Array<Record<string, unknown>>,
  updatePayloads: [] as Array<Record<string, unknown>>,
  fromMock: vi.fn(),
  getUserMock: vi.fn(),
  isSupabaseEnabled: true,
}));

vi.mock("@/lib/supabase", () => ({
  get isSupabaseEnabled() {
    return hoisted.isSupabaseEnabled;
  },
  supabase: {
    from: hoisted.fromMock,
    auth: {
      getUser: hoisted.getUserMock,
    },
  },
}));

import {
  deleteBudget,
  fetchBudgets,
  insertBudget,
  mapBudgetFromDb,
  updateBudget,
} from "@/services/budgets.service";
import { useBudgetMutations } from "@/hooks/mutations/useBudgetMutations";
import { useFinance } from "@/store/finance-store";
import { useSyncStore } from "@/store/sync-store";

describe("F3.3 — Budgets Service, Cross-Tenant Scoping & Optimistic Mutations", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    hoisted.eqCalls = [];
    hoisted.upsertPayloads = [];
    hoisted.updatePayloads = [];
    hoisted.isSupabaseEnabled = true;
    useSyncStore.getState().clearQueue();
    useFinance.setState({ budgets: [] });
  });

  it("maps snake_case DB rows to camelCase Budget domain objects with default thresholds", () => {
    const mapped = mapBudgetFromDb({
      id: "11111111-1111-4111-8111-111111111111",
      category: "Alimentación",
      amount: "4500.50",
      period: "monthly",
      alert_thresholds: null,
      archived: false,
      created_at: "2026-12-01T00:00:00Z",
      updated_at: "2026-12-02T00:00:00Z",
    });

    expect(mapped).toEqual({
      id: "11111111-1111-4111-8111-111111111111",
      category: "Alimentación",
      amount: 4500.5,
      period: "monthly",
      alertThresholds: [80, 100],
      archived: false,
      createdAt: "2026-12-01T00:00:00Z",
      updatedAt: "2026-12-02T00:00:00Z",
    });
  });

  it("enforces user_id filter on fetch, update, delete and stamps user_id on insert (cross-tenant isolation)", async () => {
    hoisted.fromMock.mockImplementation(() => ({
      select: () => ({
        eq: (col: string, val: string) => {
          hoisted.eqCalls.push({ op: "select", col, val });
          return {
            order: async () => ({ data: [], error: null }),
          };
        },
      }),
      upsert: async (payload: Record<string, unknown>) => {
        hoisted.upsertPayloads.push(payload);
        return { error: null };
      },
      update: (payload: Record<string, unknown>) => {
        hoisted.updatePayloads.push(payload);
        return {
          eq: (col: string, val: string) => {
            hoisted.eqCalls.push({ op: "update", col, val });
            return {
              eq: async (col2: string, val2: string) => {
                hoisted.eqCalls.push({ op: "update", col: col2, val: val2 });
                return { error: null };
              },
            };
          },
        };
      },
      delete: () => ({
        eq: (col: string, val: string) => {
          hoisted.eqCalls.push({ op: "delete", col, val });
          return {
            eq: async (col2: string, val2: string) => {
              hoisted.eqCalls.push({ op: "delete", col: col2, val: val2 });
              return { error: null };
            },
          };
        },
      }),
    }));

    await fetchBudgets("user-a");
    await insertBudget("user-a", {
      id: "11111111-1111-4111-8111-111111111111",
      category: "Comida",
      amount: 2000,
      period: "monthly",
      alertThresholds: [80, 100],
      archived: false,
      createdAt: "2026-12-01T00:00:00Z",
      updatedAt: "2026-12-01T00:00:00Z",
    });
    await updateBudget("user-a", "budget-of-user-b", { amount: 9999 });
    await deleteBudget("user-a", "budget-of-user-b");

    expect(hoisted.upsertPayloads[0]?.user_id).toBe("user-a");
    expect(hoisted.eqCalls).toContainEqual({ op: "select", col: "user_id", val: "user-a" });
    expect(hoisted.eqCalls).toContainEqual({ op: "update", col: "user_id", val: "user-a" });
    expect(hoisted.eqCalls).toContainEqual({ op: "delete", col: "user_id", val: "user-a" });
    expect(hoisted.eqCalls.some((c) => c.val === "user-b")).toBe(false);
  });

  it("applies optimistic local state and queues offline mutations when Supabase sync is disabled", async () => {
    hoisted.isSupabaseEnabled = false;
    const qc = new QueryClient();
    const wrapper = ({ children }: { children: React.ReactNode }) =>
      React.createElement(QueryClientProvider, { client: qc }, children);

    const { result } = renderHook(() => useBudgetMutations(), { wrapper });

    await act(async () => {
      await result.current.addBudget.mutateAsync({
        category: "Transporte",
        amount: 1200,
      });
    });

    const stateBudgets = useFinance.getState().budgets;
    expect(stateBudgets).toHaveLength(1);
    expect(stateBudgets[0].category).toBe("Transporte");

    const queued = useSyncStore.getState().syncQueue;
    expect(queued).toHaveLength(1);
    expect(queued[0]).toMatchObject({
      table: "budgets",
      action: "INSERT",
      recordId: stateBudgets[0].id,
    });
  });
});
