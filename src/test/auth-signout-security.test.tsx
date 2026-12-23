import "./indexeddb-polyfill";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
  const userId = "user-a";
  return {
    userId,
    signOut: vi.fn(async () => ({ error: null })),
    getSession: vi.fn(async () => ({
      data: { session: { user: { id: userId, email: "ana@example.com" } } },
    })),
    authCallback: null as ((event: string, session: unknown) => Promise<void> | void) | null,
    onAuthStateChange: vi.fn((cb: (event: string, session: unknown) => Promise<void> | void) => {
      mocks.authCallback = cb;
      return { data: { subscription: { unsubscribe: vi.fn() } } };
    }),
    getAal: vi.fn(async () => ({
      data: { currentLevel: "aal1", nextLevel: "aal1" },
      error: null,
    })),
    purgeAllEncryptedStorage: vi.fn(async () => undefined),
    clearAuditLogs: vi.fn(async () => undefined),
    auditLogout: vi.fn(async () => undefined),
  };
});

vi.mock("@/lib/supabase", () => ({
  isSupabaseEnabled: true,
  supabase: {
    auth: {
      getSession: mocks.getSession,
      onAuthStateChange: mocks.onAuthStateChange,
      signOut: mocks.signOut,
      mfa: { getAuthenticatorAssuranceLevel: mocks.getAal },
    },
  },
}));

vi.mock("@/lib/encrypted-storage", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/encrypted-storage")>();
  return {
    ...actual,
    purgeAllEncryptedStorage: mocks.purgeAllEncryptedStorage,
  };
});

vi.mock("@/lib/audit-logger", () => ({
  audit: { logout: mocks.auditLogout },
  clearAuditLogs: mocks.clearAuditLogs,
}));

import { AuthProvider, useAuth } from "@/context/AuthContext";
import { useFinance } from "@/store/finance-store";
import { useSyncStore } from "@/store/sync-store";

function SignOutHarness() {
  const { signOut, loading } = useAuth();
  return (
    <div>
      <span>{loading ? "loading" : "ready"}</span>
      <button type="button" onClick={() => void signOut()}>
        logout
      </button>
    </div>
  );
}

describe("AuthContext.signOut — SEC-015 local cleanup", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    sessionStorage.clear();
    useSyncStore.getState().clearQueue();
    useFinance.setState({
      fixedItems: [],
      transactions: [
        {
          id: "tx-1",
          type: "expense",
          category: "Comida",
          concept: "Café",
          amount: 50,
          date: "2026-12-01",
        },
      ],
      goals: [],
      debts: [],
      goalFolders: [],
      budgets: [
        {
          id: "budget-1",
          category: "Comida",
          amount: 1000,
          period: "monthly",
          alertThresholds: [80, 100],
          archived: false,
          createdAt: "2026-12-01T00:00:00Z",
          updatedAt: "2026-12-01T00:00:00Z",
        },
      ],
      changeLog: [],
      accounts: [
        {
          id: "acc-1",
          name: "Cuenta principal",
          type: "bank",
          initialBalance: 1000,
          currency: "MXN",
        },
      ],
      profile: { name: "Ana", email: "ana@example.com", currency: "MXN" },
      appSettings: {
        accentColor: "emerald",
        compactMode: false,
        glassEffect: true,
        conflictResolved: false,
        notifications: {
          enabled: true,
          pushEnabled: true,
          localEnabled: true,
          inAppToastEnabled: true,
          goalDeadlineReminders: true,
          upcomingDays: [7, 3, 1, 0],
          overdueAlert: true,
          overdueRepeat: "every_3_days",
          behindPaceAlert: true,
          behindPaceRepeat: "weekly",
          behindPaceTolerancePct: 2,
          fixedItemReminders: true,
          notifyFixedExpenses: true,
          notifyFixedIncomes: true,
          notifyFixedSavings: true,
          fixedUpcomingDays: [3, 1, 0],
          skipIfAlreadyRecorded: true,
          preferredTime: "09:00",
          quietHoursEnabled: false,
          quietHours: { start: "22:00", end: "08:00" },
          soundEnabled: true,
          vibrationEnabled: true,
          hideAmountsInNotifications: true,
        },
        accessibility: {
          textScale: "normal",
          textScalePercent: 100,
          highContrast: false,
          reduceMotion: false,
          dyslexicFont: false,
          underlineLinks: false,
          largeTouchTargets: false,
          colorBlindMode: "none",
          enhancedFocusRing: false,
        },
        customCategories: [{ id: "cat-1", name: "Mascotas", emoji: "🐾" }],
      },
    });

    useSyncStore.getState().addMutation({
      table: "transactions",
      action: "INSERT",
      recordId: "tx-1",
    });

    localStorage.setItem("sb-test-auth-token", "secret-session");
    localStorage.setItem("finance-pal-client-id", "client-1");
    localStorage.setItem("finance-pal-device-id", "device-1");
    localStorage.setItem("fp-theme-pref", JSON.stringify({ theme: "dark", accentColor: "rose" }));
    sessionStorage.setItem("fp_password_recovery", "1");
  });

  it("purges local storage, sync queue and every in-memory user slice on logout", async () => {
    render(
      <AuthProvider>
        <SignOutHarness />
      </AuthProvider>,
    );

    await screen.findByText("ready");
    fireEvent.click(screen.getByRole("button", { name: "logout" }));

    await waitFor(() =>
      expect(mocks.purgeAllEncryptedStorage).toHaveBeenCalledWith(mocks.userId),
    );
    await waitFor(() => expect(mocks.clearAuditLogs).toHaveBeenCalled());

    expect(mocks.signOut).toHaveBeenCalled();
    // LOG-M01-04 / SEC-015: do not write an audit.logout entry right before clearAuditLogs() wipes it.
    expect(mocks.auditLogout).not.toHaveBeenCalled();

    const state = useFinance.getState();
    expect(state.fixedItems).toEqual([]);
    expect(state.transactions).toEqual([]);
    expect(state.goals).toEqual([]);
    expect(state.debts).toEqual([]);
    expect(state.goalFolders).toEqual([]);
    expect(state.budgets).toEqual([]);
    expect(state.accounts).toEqual([]);
    expect(state.changeLog).toEqual([]);
    expect(state.profile).toEqual({ name: "", currency: "MXN" });
    expect(state.appSettings.customCategories).toEqual([]);
    expect(state.theme).toBe("system");
    expect(useSyncStore.getState().syncQueue).toEqual([]);

    expect(localStorage.getItem("sb-test-auth-token")).toBeNull();
    expect(localStorage.getItem("finance-pal-client-id")).toBeNull();
    expect(localStorage.getItem("finance-pal-device-id")).toBeNull();
    expect(localStorage.getItem("fp-theme-pref")).toBeNull();
    expect(sessionStorage.length).toBe(0);
  });

  it("also purges local data on external SIGNED_OUT event (SEC-M01-03)", async () => {
    render(
      <AuthProvider>
        <SignOutHarness />
      </AuthProvider>,
    );

    await screen.findByText("ready");
    expect(mocks.authCallback).toBeTypeOf("function");

    await mocks.authCallback!("SIGNED_OUT", null);

    await waitFor(() =>
      expect(mocks.purgeAllEncryptedStorage).toHaveBeenCalledWith(mocks.userId),
    );
    await waitFor(() => expect(mocks.clearAuditLogs).toHaveBeenCalled());
    expect(useFinance.getState().transactions).toEqual([]);
    expect(useSyncStore.getState().syncQueue).toEqual([]);
    expect(localStorage.getItem("sb-test-auth-token")).toBeNull();
    expect(sessionStorage.length).toBe(0);
  });
});
