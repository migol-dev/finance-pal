import { useCallback, useEffect, useMemo, useRef } from 'react';
import { useIsRestoring } from '@tanstack/react-query';
import { useShallow } from 'zustand/react/shallow';
import { generateSecureId } from '@/lib/sanitizers';
import { useFinance, useFinanceHydrated } from '@/store/finance-store';
import type { ExportScopes } from '@/store/finance-store';
import { isSupabaseEnabled } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { useAccountsQuery } from '@/hooks/queries/useAccountsQuery';
import { useTransactionsQuery } from '@/hooks/queries/useTransactionsQuery';
import { useFixedItemsQuery } from '@/hooks/queries/useFixedItemsQuery';
import { useGoalsQuery } from '@/hooks/queries/useGoalsQuery';
import { useGoalFoldersQuery } from '@/hooks/queries/useGoalFoldersQuery';
import { useDebtsQuery } from '@/hooks/queries/useDebtsQuery';
import { useBudgetsQuery } from '@/hooks/queries/useBudgetsQuery';
import { useAccountMutations } from '@/hooks/mutations/useAccountMutations';
import { useTransactionMutations } from '@/hooks/mutations/useTransactionMutations';
import { useFixedItemMutations } from '@/hooks/mutations/useFixedItemMutations';
import { useGoalMutations } from '@/hooks/mutations/useGoalMutations';
import type { FinalizeGoalInput, SpendFromGoalInput } from '@/store/slices/goal-slice';
import { useGoalFolderMutations } from '@/hooks/mutations/useGoalFolderMutations';
import { useDebtMutations } from '@/hooks/mutations/useDebtMutations';
import { useBudgetMutations } from '@/hooks/mutations/useBudgetMutations';
import type { NewBudgetInput } from '@/store/slices/budget-slice';
import { useCloudSyncMutations } from '@/hooks/mutations/useCloudSyncMutations';
import { useReceiptMutations } from '@/hooks/mutations/useReceiptMutations';
import type {
  UploadReceiptForTransactionInput,
  DeleteReceiptForTransactionInput,
} from '@/hooks/mutations/useReceiptMutations';
import { fetchUserSettings, upsertUserSettings } from '@/services/settings.service';
import {
  getDueOccurrencesForFixedItem,
  setCachedCustomCategories,
  type Account,
  type Transaction,
  type FixedItem,
  type Goal,
  type GoalFolder,
  type Debt,
  type DebtPayment,
  type Budget,
  type ThemeMode,
  type UserProfile,
  type ChangeLogEntry,
  type AppSettings,
  type AccentColor,
  type NotificationPreferences,
  type AccessibilitySettings,
  type CustomCategory,
} from '@/lib/finance';

// Hook fachada: único punto de entrada para componentes y páginas.
// - Datos de servidor: React Query como fuente de verdad cuando Supabase está habilitado.
// - Mutations: hooks de mutations (optimistic update en Zustand + red + invalidación).
// - Estado UI y operaciones locales: Zustand (nunca toca la red).

const scheduledInFlightKeys = new Set<string>();

type UiSelection = {
  accounts: Account[];
  transactions: Transaction[];
  fixedItems: FixedItem[];
  goals: Goal[];
  goalFolders: GoalFolder[];
  debts: Debt[];
  budgets: Budget[];
  theme: ThemeMode;
  profile: UserProfile;
  activeYear: number;
  activeMonth: number;
  syncFiltersToURL: boolean;
  changeLog: ChangeLogEntry[];
  appSettings: AppSettings;
  setTheme: (t: ThemeMode) => void;
  toggleTheme: () => void;
  setProfile: (p: Partial<UserProfile>) => void;
  setActive: (year: number, month: number) => void;
  resetToToday: () => void;
  ensureScheduledTransactions: () => void;
  setSyncFiltersToURL: (v: boolean) => void;
  setAccentColor: (color: AccentColor) => void;
  setCompactMode: (compact: boolean) => void;
  setGlassEffect: (glass: boolean) => void;
  setNotificationPrefs: (prefs: Partial<NotificationPreferences>) => void;
  setAccessibilitySettings: (prefs: Partial<AccessibilitySettings>) => void;
  clearChangeLog: () => void;
  addCustomCategory: (cat: { name: string; emoji?: string; icon?: import('@/lib/icon-ids').AppIconId }) => CustomCategory | null;
  updateCustomCategory: (id: string, patch: { name?: string; emoji?: string; icon?: import('@/lib/icon-ids').AppIconId }) => void;
  removeCustomCategory: (id: string) => void;
  exportData: (scopes?: ExportScopes) => string;
  importData: (
    json: string,
    scopes?: ExportScopes,
  ) => Promise<{ ok: boolean; error?: string; warnings?: string[] }>;
  resetAll: () => void;
  migrateReceiptsInPlace: () => Promise<void>;
  cleanupOrphanReceipts: (
    deleteFiles?: boolean,
  ) => Promise<{ orphans: string[]; freedBytes: number }>;
};

export function useFinanceData() {
  const { session } = useAuth();
  const userId = session?.user?.id;
  const isSupabase = isSupabaseEnabled && !!session;

  // --- Queries (solo lectura) ---
  const accountsQuery = useAccountsQuery();
  const transactionsQuery = useTransactionsQuery();
  const fixedItemsQuery = useFixedItemsQuery();
  const goalsQuery = useGoalsQuery();
  const goalFoldersQuery = useGoalFoldersQuery();
  const debtsQuery = useDebtsQuery();
  const budgetsQuery = useBudgetsQuery();

  // --- Mutations (escritura) ---
  const accountM = useAccountMutations();
  const txM = useTransactionMutations();
  const fixedM = useFixedItemMutations();
  const goalM = useGoalMutations();
  const folderM = useGoalFolderMutations();
  const debtM = useDebtMutations();
  const budgetM = useBudgetMutations();
  const cloudSyncM = useCloudSyncMutations();
  const receiptM = useReceiptMutations();

  // --- Estado UI + datos locales (Zustand, sin red) ---
  const ui = useFinance(
    useShallow((state): UiSelection => ({
      accounts: state.accounts,
      transactions: state.transactions,
      fixedItems: state.fixedItems,
      goals: state.goals,
      goalFolders: state.goalFolders,
      debts: state.debts,
      budgets: state.budgets,
      theme: state.theme,
      profile: state.profile,
      activeYear: state.activeYear,
      activeMonth: state.activeMonth,
      syncFiltersToURL: state.syncFiltersToURL,
      changeLog: state.changeLog,
      appSettings: state.appSettings,
      setTheme: state.setTheme,
      toggleTheme: state.toggleTheme,
      setProfile: state.setProfile,
      setActive: state.setActive,
      resetToToday: state.resetToToday,
      ensureScheduledTransactions: state.ensureScheduledTransactions,
      setSyncFiltersToURL: state.setSyncFiltersToURL,
      setAccentColor: state.setAccentColor,
      setCompactMode: state.setCompactMode,
      setGlassEffect: state.setGlassEffect,
      setNotificationPrefs: state.setNotificationPrefs,
      setAccessibilitySettings: state.setAccessibilitySettings,
      clearChangeLog: state.clearChangeLog,
      addCustomCategory: state.addCustomCategory,
      updateCustomCategory: state.updateCustomCategory,
      removeCustomCategory: state.removeCustomCategory,
      exportData: state.exportData,
      importData: state.importData,
      resetAll: state.resetAll,
      migrateReceiptsInPlace: state.migrateReceiptsInPlace,
      cleanupOrphanReceipts: state.cleanupOrphanReceipts,
    })),
  );

  useEffect(() => {
    setCachedCustomCategories(ui.appSettings?.customCategories);
  }, [ui.appSettings?.customCategories]);

  // --- Sincronización de settings con la nube (Fase 8) ---
  // Los slices ya no tocan la red: la carga inicial y el upsert reactivo viven aquí.
  const settingsReadyFor = useRef<string | null>(null);

  // Carga inicial al detectar sesión: aplica theme/profile/notificationPrefs guardados en la nube.
  useEffect(() => {
    if (!isSupabaseEnabled || !userId) return;
    if (settingsReadyFor.current === userId) return;
    fetchUserSettings(userId)
      .then((remote) => {
        if (!remote) return;
        const store = useFinance.getState();
        store.setTheme(remote.theme);
        store.setProfile(remote.profile);
        if (remote.notificationPrefs) {
          store.setNotificationPrefs(remote.notificationPrefs);
        }
      })
      .catch(() => {})
      .finally(() => {
        settingsReadyFor.current = userId;
      });
  }, [userId]);

  // Upsert reactivo: cuando theme/profile/notificationPrefs locales cambian, se suben a user_settings.
  useEffect(() => {
    if (!isSupabaseEnabled || !userId) return;
    if (settingsReadyFor.current !== userId) return; // espera la carga inicial
    upsertUserSettings(userId, {
      theme: ui.theme,
      profile: ui.profile,
      notificationPrefs: ui.appSettings?.notifications,
    }).catch(() => {});
  }, [userId, ui.theme, ui.profile, ui.appSettings?.notifications]);

  // --- Datos: Coherencia contable atómica (sin lecturas desgarradas entre entidades) ---
  const isRestoring = useIsRestoring();
  const isStoreHydrated = useFinanceHydrated();
  const hasCoherentCloudSnapshot =
    accountsQuery.data !== undefined &&
    transactionsQuery.data !== undefined &&
    fixedItemsQuery.data !== undefined &&
    goalsQuery.data !== undefined &&
    debtsQuery.data !== undefined;

  const useCloudBlock = isSupabase && hasCoherentCloudSnapshot;

  const accounts = useMemo((): Account[] => {
    if (useCloudBlock && accountsQuery.data) return accountsQuery.data;
    return ui.accounts;
  }, [useCloudBlock, accountsQuery.data, ui.accounts]);

  const transactions = useMemo((): Transaction[] => {
    if (useCloudBlock && transactionsQuery.data) return transactionsQuery.data;
    return ui.transactions;
  }, [useCloudBlock, transactionsQuery.data, ui.transactions]);

  const fixedItems = useMemo((): FixedItem[] => {
    if (useCloudBlock && fixedItemsQuery.data) return fixedItemsQuery.data;
    return ui.fixedItems;
  }, [useCloudBlock, fixedItemsQuery.data, ui.fixedItems]);

  const goals = useMemo((): Goal[] => {
    if (useCloudBlock && goalsQuery.data) return goalsQuery.data;
    return ui.goals;
  }, [useCloudBlock, goalsQuery.data, ui.goals]);

  const goalFolders = useMemo((): GoalFolder[] => {
    if (useCloudBlock && goalFoldersQuery.data) return goalFoldersQuery.data;
    return ui.goalFolders;
  }, [useCloudBlock, goalFoldersQuery.data, ui.goalFolders]);

  const debts = useMemo((): Debt[] => {
    if (useCloudBlock && debtsQuery.data) return debtsQuery.data;
    return ui.debts;
  }, [useCloudBlock, debtsQuery.data, ui.debts]);

  const budgets = useMemo((): Budget[] => {
    if (useCloudBlock && budgetsQuery.data) return budgetsQuery.data;
    return ui.budgets;
  }, [useCloudBlock, budgetsQuery.data, ui.budgets]);

  // Flag ensuring Dashboard never renders partial/intermediate balances before coherent hydration
  const hasLocalBalanceSnapshot =
    isStoreHydrated &&
    Boolean(ui.appSettings?.conflictResolved) &&
    (ui.accounts.length > 0 || ui.transactions.length > 0);
  const isInitialDataReady = !isSupabase
    ? isStoreHydrated
    : useCloudBlock || (!isRestoring && hasLocalBalanceSnapshot);

  // --- Reconciliación de transacciones programadas (Zustand + Supabase) ---
  const reconcileScheduledTransactions = useCallback(() => {
    if (!isSupabase) {
      ui.ensureScheduledTransactions?.();
      return;
    }

    if (
      !userId ||
      !fixedItemsQuery.isSuccess ||
      !transactionsQuery.isSuccess ||
      fixedItemsQuery.isFetching ||
      transactionsQuery.isFetching
    ) {
      return;
    }

    for (const f of fixedItems) {
      try {
        const dueTxs = getDueOccurrencesForFixedItem(f, transactions);
        for (const tx of dueTxs) {
          const key = `${userId}:${tx.id}`;
          if (scheduledInFlightKeys.has(key)) continue;
          scheduledInFlightKeys.add(key);
          const safeAccountId =
            tx.accountId &&
            (!accountsQuery.isSuccess || accounts.some((a) => a.id === tx.accountId))
              ? tx.accountId
              : undefined;
          const safeTx: Transaction = { ...tx, accountId: safeAccountId };
          txM.addTransaction.mutateAsync(safeTx).catch((err) => {
            scheduledInFlightKeys.delete(key);
            console.error('[useFinanceData] Error al registrar movimiento programado:', f.id, err);
          });
        }
      } catch (err) {
        console.error('[useFinanceData] Error evaluando concepto fijo:', f.id, err);
      }
    }
  }, [
    isSupabase,
    userId,
    accounts,
    fixedItems,
    transactions,
    accountsQuery.isSuccess,
    fixedItemsQuery.isSuccess,
    fixedItemsQuery.isFetching,
    transactionsQuery.isSuccess,
    transactionsQuery.isFetching,
    txM.addTransaction,
    ui,
  ]);

  useEffect(() => {
    reconcileScheduledTransactions();
  }, [reconcileScheduledTransactions]);

  // --- Estado de carga del servidor ---
  const isLoading =
    isSupabase &&
    (accountsQuery.isLoading ||
      transactionsQuery.isLoading ||
      fixedItemsQuery.isLoading ||
      goalsQuery.isLoading ||
      goalFoldersQuery.isLoading ||
      debtsQuery.isLoading ||
      budgetsQuery.isLoading);

  const isError =
    isSupabase &&
    (accountsQuery.isError ||
      transactionsQuery.isError ||
      fixedItemsQuery.isError ||
      goalsQuery.isError ||
      goalFoldersQuery.isError ||
      debtsQuery.isError ||
      budgetsQuery.isError);

  const error =
    accountsQuery.error ||
    transactionsQuery.error ||
    fixedItemsQuery.error ||
    goalsQuery.error ||
    goalFoldersQuery.error ||
    debtsQuery.error ||
    budgetsQuery.error ||
    null;

  const refetchAll = () => {
    accountsQuery.refetch();
    transactionsQuery.refetch();
    fixedItemsQuery.refetch();
    goalsQuery.refetch();
    goalFoldersQuery.refetch();
    debtsQuery.refetch();
    budgetsQuery.refetch();
  };

  return {
    // --- Datos de servidor (React Query como source of truth) ---
    accounts,
    transactions,
    fixedItems,
    goals,
    goalFolders,
    debts,
    budgets,

    // --- Estado de carga del servidor ---
    isLoading,
    isInitialDataReady,
    isError,
    error,
    refetchAll,
    refetch: refetchAll,

    // --- Mutations de red (optimistic update + Supabase + invalidación) ---
    addAccount: (a: Omit<Account, 'id'>) => {
      const payload = { ...a, id: generateSecureId() } as Account;
      return accountM.addAccount.mutateAsync(payload);
    },
    updateAccount: (id: string, patch: Partial<Account>) =>
      accountM.updateAccount.mutateAsync({ id, patch }),
    removeAccount: (id: string) => accountM.removeAccount.mutateAsync(id),
    mergeAccounts: (fromIds: string[], intoId: string) =>
      accountM.mergeAccounts.mutateAsync({ fromIds, intoId }),

    // transactions
    addTx: async (t: Omit<Transaction, 'id'> & { id?: string }): Promise<string> => {
      const id = t.id ?? generateSecureId();
      const payload = { ...t, id } as Transaction;
      await txM.addTransaction.mutateAsync(payload);
      return id;
    },
    addTransaction: async (t: Omit<Transaction, 'id'> & { id?: string }): Promise<string> => {
      const id = t.id ?? generateSecureId();
      const payload = { ...t, id } as Transaction;
      await txM.addTransaction.mutateAsync(payload);
      return id;
    },
    updateTx: (id: string, p: Partial<Transaction>) =>
      txM.updateTransaction.mutateAsync({ id, patch: p }),
    removeTx: (id: string) => txM.removeTransaction.mutateAsync(id),

    // fixed items
    addFixed: (i: Omit<FixedItem, 'id'>) => fixedM.addFixedItem.mutateAsync(i),
    updateFixed: (id: string, p: Partial<FixedItem>) =>
      fixedM.updateFixedItem.mutateAsync({ id, patch: p }),
    removeFixed: (id: string) => fixedM.removeFixedItem.mutateAsync(id),
    toggleFixed: (id: string) => fixedM.toggleFixedItem.mutateAsync(id),

    // goals
    addGoal: (g: Omit<Goal, 'id'>) => goalM.addGoal.mutateAsync(g),
    updateGoal: (id: string, p: Partial<Goal>) => goalM.updateGoal.mutateAsync({ id, patch: p }),
    removeGoal: (id: string) => goalM.removeGoal.mutateAsync(id),
    contributeGoal: (id: string, amount: number, date?: string, accountId?: string) =>
      goalM.contributeToGoal.mutateAsync({ id, amount, date, accountId }),
    spendFromGoal: (input: SpendFromGoalInput) =>
      goalM.spendFromGoal.mutateAsync(input),
    finalizeGoal: (input: FinalizeGoalInput) =>
      goalM.finalizeGoal.mutateAsync(input),
    reopenGoal: (goalId: string) => goalM.reopenGoal.mutateAsync(goalId),

    // goal folders
    addGoalFolder: (f: Omit<GoalFolder, 'id'>) => folderM.addGoalFolder.mutateAsync(f),
    updateGoalFolder: (id: string, p: Partial<GoalFolder>) =>
      folderM.updateGoalFolder.mutateAsync({ id, patch: p }),
    removeGoalFolder: (id: string) => folderM.removeGoalFolder.mutateAsync(id),
    reorderGoalFolders: (folders: GoalFolder[]) => folderM.reorderGoalFolders.mutateAsync(folders),

    // debts
    addDebt: (d: Omit<Debt, 'id' | 'payments'>) => debtM.addDebt.mutateAsync(d),
    updateDebt: (id: string, p: Partial<Debt>) => debtM.updateDebt.mutateAsync({ id, patch: p }),
    removeDebt: (id: string) => debtM.removeDebt.mutateAsync(id),
    addDebtPayment: (debtId: string, p: Omit<DebtPayment, 'id'>) =>
      debtM.addDebtPayment.mutateAsync({ debtId, payment: p }),
    removeDebtPayment: (debtId: string, paymentId: string) =>
      debtM.removeDebtPayment.mutateAsync({ debtId, paymentId }),

    // budgets
    addBudget: (b: NewBudgetInput) => budgetM.addBudget.mutateAsync(b),
    updateBudget: (id: string, p: Partial<Budget>) =>
      budgetM.updateBudget.mutateAsync({ id, patch: p }),
    removeBudget: (id: string) => budgetM.removeBudget.mutateAsync(id),
    archiveBudget: (id: string, archived: boolean) =>
      budgetM.archiveBudget.mutateAsync({ id, archived }),

    // --- Estado de UI (Zustand — NO toca la red) ---
    theme: ui.theme,
    setTheme: ui.setTheme,
    toggleTheme: ui.toggleTheme,
    profile: ui.profile,
    setProfile: ui.setProfile,
    activeYear: ui.activeYear,
    activeMonth: ui.activeMonth,
    setActive: ui.setActive,
    resetToToday: ui.resetToToday,
    syncFiltersToURL: ui.syncFiltersToURL,
    setSyncFiltersToURL: ui.setSyncFiltersToURL,
    changeLog: ui.changeLog,
    clearChangeLog: ui.clearChangeLog,
    appSettings: ui.appSettings,
    setAccentColor: ui.setAccentColor,
    setCompactMode: ui.setCompactMode,
    setGlassEffect: ui.setGlassEffect,
    setNotificationPrefs: ui.setNotificationPrefs,
    setAccessibilitySettings: ui.setAccessibilitySettings,
    customCategories: ui.appSettings?.customCategories ?? [],
    addCustomCategory: ui.addCustomCategory,
    updateCustomCategory: ui.updateCustomCategory,
    removeCustomCategory: ui.removeCustomCategory,

    // --- Operaciones de datos locales / híbridas ---
    ensureScheduledTransactions: reconcileScheduledTransactions,
    exportData: ui.exportData,
    importData: ui.importData,
    resetAll: ui.resetAll,
    migrateReceiptsInPlace: ui.migrateReceiptsInPlace,
    cleanupOrphanReceipts: ui.cleanupOrphanReceipts,
    // --- Operaciones en lote (React Query mutations — ya no viven en Zustand) ---
    downloadFromCloud: () => cloudSyncM.downloadFromCloud.mutateAsync(),
    syncAllToCloud: () =>
      cloudSyncM.syncAllToCloud.mutateAsync().then((r) => r.syncedCount),
    loadSettingsFromCloud: () => cloudSyncM.loadSettingsFromCloud.mutateAsync(),
    isSyncingToCloud: cloudSyncM.syncAllToCloud.isPending,
    isDownloadingFromCloud: cloudSyncM.downloadFromCloud.isPending,

    // --- Recibos fotográficos (Supabase Storage) ---
    uploadReceipt: (input: UploadReceiptForTransactionInput) =>
      receiptM.uploadReceiptForTransaction.mutateAsync(input),
    deleteReceipt: (input: DeleteReceiptForTransactionInput) =>
      receiptM.deleteReceiptForTransaction.mutateAsync(input),
  };
}
