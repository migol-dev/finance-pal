import { render } from "@testing-library/react";
import Dashboard from "@/pages/Dashboard";
import { BottomNavV2 } from "@/components/app/BottomNavV2";
import { MemoryRouter } from "react-router-dom";
import { describe, it, expect, vi } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

// Mock zustand store to provide consistent state (avoid top-level imported variables inside hoisted vi.mock)
vi.mock("@/store/finance-store", () => {
  const state = {
    transactions: [],
    goals: [],
    debts: [],
    accounts: [],
    fixedItems: [],
    theme: "light",
    accentColor: "emerald",
    currency: "MXN",
    activeYear: 2026,
    activeMonth: 11,
    setActive: vi.fn(),
    setMonth: vi.fn(),
    ensureScheduledTransactions: vi.fn(),
    appSettings: {
      accentColor: "emerald",
      compactMode: false,
      glassEffect: true,
      conflictResolved: false,
      customCategories: [],
      notifications: { enabled: true },
      accessibility: { textScale: "normal", textScalePercent: 100 },
    },
    profile: { name: "Test User", currency: "MXN" },
  };
  return {
    useFinance: (selector: any) => (selector ? selector(state) : state),
    useFinanceHydrated: () => true,
  };
});

vi.mock("@/store/sync-store", () => ({
  useSyncStore: () => ({
    isOnline: true,
    lastSync: new Date().toISOString(),
  }),
}));

vi.mock("@/hooks/useAuth", () => ({
  useAuth: () => ({
    session: { user: { id: "test-user" } },
  }),
}));

const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });

describe("UI Snapshots (V2)", () => {
  it("renders DashboardV2 snapshot", () => {
    const { container } = render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <Dashboard />
        </MemoryRouter>
      </QueryClientProvider>
    );
    expect(container).toMatchSnapshot();
  });

  it("renders BottomNavV2 snapshot", () => {
    const { container } = render(
      <MemoryRouter>
        <BottomNavV2 />
      </MemoryRouter>
    );
    expect(container).toMatchSnapshot();
  });
});
