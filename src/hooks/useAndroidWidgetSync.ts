import { useCallback, useEffect, useRef } from "react";
import { App as CapApp } from "@capacitor/app";
import { Capacitor, type PluginListenerHandle } from "@capacitor/core";
import { useAuth } from "@/context/AuthContext";
import { useFinanceData } from "@/hooks/useFinanceData";
import { useSystemTheme } from "@/hooks/useSystemTheme";
import { buildWidgetDomainSnapshot, reconcilePendingWidgetActions } from "@/lib/widgets";
import { isSupabaseEnabled } from "@/lib/supabase";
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
  const { resolvedTheme } = useSystemTheme();
  const { session } = useAuth();
  const syncingRef = useRef(false);
  const financeRef = useRef(finance);
  financeRef.current = finance;

  const drainPendingActions = useCallback(async () => {
    if (!isAndroidWidgetBridgeActive() || syncingRef.current) return;
    syncingRef.current = true;
    try {
      const { actions } = await FinanceWidgets.consumePendingActions();
      if (!Array.isArray(actions) || actions.length === 0) return;

      const cur = financeRef.current;
      const result = await reconcilePendingWidgetActions(actions, {
        accounts: cur.accounts,
        fixedItems: cur.fixedItems,
        addTx: cur.addTx,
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
  }, []);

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
}
