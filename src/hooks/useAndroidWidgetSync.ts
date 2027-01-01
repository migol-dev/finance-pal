import { useCallback, useContext, useEffect, useRef } from "react";
import { QueryClientContext } from "@tanstack/react-query";
import { App as CapApp } from "@capacitor/app";
import { Capacitor, type PluginListenerHandle } from "@capacitor/core";
import { useAuth } from "@/context/AuthContext";
import { useFinanceData } from "@/hooks/useFinanceData";
import { useSystemTheme } from "@/hooks/useSystemTheme";
import { buildWidgetDomainSnapshot, reconcilePendingWidgetActions } from "@/lib/widgets";
import { financeKeys } from "@/lib/queryKeys";
import type { Transaction } from "@/lib/finance";
import { isSupabaseEnabled, supabaseAnonKey, supabaseUrl } from "@/lib/supabase";
import { useFinance } from "@/store/finance-store";
import { FinanceWidgets, clearAndroidWidgetSnapshotSafe } from "@/plugins/finance-widgets";

const SYNC_DEBOUNCE_MS = 400;

export function isAndroidWidgetBridgeActive(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === "android";
}

/**
 * Keeps Android Glance home screen widgets synchronized with useFinanceData()
 * and drains queued 1-tap native actions idempotently.
 */
export function useAndroidWidgetSync(): void {
  const finance = useFinanceData();
  const queryClient = useContext(QueryClientContext);
  const { resolvedTheme } = useSystemTheme();
  const { session } = useAuth();
  const syncingRef = useRef(false);
  const financeRef = useRef(finance);
  financeRef.current = finance;

  // Keep native WorkManager cloud auth aligned with the short-lived access_token ONLY (never refresh_token).
  useEffect(() => {
    if (!isAndroidWidgetBridgeActive()) return;
    if (!isSupabaseEnabled || !session?.access_token || !session.user?.id || !session.expires_at) {
      void FinanceWidgets.syncCloudAuth({ auth: null }).catch(() => {});
      return;
    }
    void FinanceWidgets.syncCloudAuth({
      auth: {
        supabaseUrl,
        anonKey: supabaseAnonKey,
        userId: session.user.id,
        accessToken: session.access_token,
        expiresAtEpochSec: session.expires_at,
      },
    }).catch(() => {});
  }, [session?.access_token, session?.user?.id, session?.expires_at]);

  const drainPendingActions = useCallback(async () => {
    if (!isAndroidWidgetBridgeActive() || syncingRef.current || !financeRef.current.isInitialDataReady) return;
    syncingRef.current = true;
    try {
      const { actions } = await FinanceWidgets.consumePendingActions();
      if (!Array.isArray(actions) || actions.length === 0) return;

      const cur = financeRef.current;
      const result = await reconcilePendingWidgetActions(actions, {
        accounts: cur.accounts,
        fixedItems: cur.fixedItems,
        addTx: cur.addTx,
        mirrorSyncedTx: (tx: Transaction) => {
          const store = useFinance.getState();
          if (!store.transactions.some((existing) => existing.id === tx.id)) {
            useFinance.setState({ transactions: [tx, ...store.transactions] });
          }
          queryClient?.setQueryData<Transaction[]>(financeKeys.transactions(), (prev) => {
            if (!prev) return [tx];
            if (prev.some((existing) => existing.id === tx.id)) return prev;
            return [tx, ...prev];
          });
        },
        contributeGoal: cur.contributeGoal,
        updateAccount: cur.updateAccount,
      });

      if (result.processedIds.length > 0) {
        await FinanceWidgets.acknowledgeActions({ actionIds: result.processedIds });
      }
    } catch {
      // Errors leave unacknowledged actions queued for the next foreground pass.
    } finally {
      syncingRef.current = false;
    }
  }, [queryClient]);

  useEffect(() => {
    if (!isAndroidWidgetBridgeActive()) return;
    if (isSupabaseEnabled && !session) {
      void clearAndroidWidgetSnapshotSafe();
      return;
    }

    const timer = window.setTimeout(() => {
      const snapshot = buildWidgetDomainSnapshot({
        accounts: finance.accounts,
        transactions: finance.transactions,
        fixedItems: finance.fixedItems,
        goals: finance.goals,
        debts: finance.debts,
        budgets: finance.budgets,
        currency: finance.profile?.currency ?? "MXN",
        appTheme: resolvedTheme === "dark" ? "dark" : "light",
        appAccent: finance.appSettings?.accentColor ?? "emerald",
        customCategories: finance.customCategories,
      });
      void FinanceWidgets.syncSnapshot({ snapshot }).catch(() => {});
    }, SYNC_DEBOUNCE_MS);

    return () => window.clearTimeout(timer);
  }, [
    session,
    resolvedTheme,
    finance.accounts,
    finance.transactions,
    finance.fixedItems,
    finance.goals,
    finance.debts,
    finance.budgets,
    finance.profile?.currency,
    finance.appSettings?.accentColor,
    finance.customCategories,
  ]);

  useEffect(() => {
    if (!isAndroidWidgetBridgeActive()) return;
    const handles: PluginListenerHandle[] = [];

    void drainPendingActions();

    void CapApp.addListener("appStateChange", (state) => {
      if (state.isActive) void drainPendingActions();
    }).then((h) => handles.push(h));

    void FinanceWidgets.addListener("widgetActionQueued", () => {
      void drainPendingActions();
    }).then((h) => handles.push(h));

    return () => {
      for (const h of handles) {
        void h.remove();
      }
    };
  }, [drainPendingActions]);

  useEffect(() => {
    if (!isAndroidWidgetBridgeActive() || !finance.isInitialDataReady) return;
    void drainPendingActions();
  }, [finance.isInitialDataReady, drainPendingActions]);
}
