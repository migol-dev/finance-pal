import { useEffect, useState } from "react";
import { create } from "zustand";
import { createSettingsSlice, SettingsSlice } from "./slices/settings-slice";
import { createAccountSlice, AccountSlice } from "./slices/account-slice";
import { createGoalSlice, GoalSlice } from "./slices/goal-slice";
import { createDebtSlice, DebtSlice } from "./slices/debt-slice";
import { createFixedSlice, FixedSlice } from "./slices/fixed-slice";
import { createTransactionSlice, TransactionSlice } from "./slices/transaction-slice";
import { createBudgetSlice, BudgetSlice } from "./slices/budget-slice";
import { persist } from "zustand/middleware";
import { getDueOccurrencesForFixedItem, DEFAULT_NOTIFICATION_PREFS, DEFAULT_ACCESSIBILITY_SETTINGS } from "@/lib/finance";
import { applyExportPrivacy, resolveExportPrivacy } from "@/lib/export/privacy";
import { parseAndValidateImport } from "@/lib/import";
import { Filesystem, Directory } from "@capacitor/filesystem";
import { Capacitor } from "@capacitor/core";
import { supabase } from "@/lib/supabase";
import { saveEncryptedState, loadEncryptedState, clearEncryptedState, isEncryptionAvailable, extractReceiptsToIndexedDB, restoreReceiptsFromIndexedDB } from '@/lib/encrypted-storage';
import { audit } from '@/lib/audit-logger';
import { migrateData, sanitizeMigratedData } from '@/lib/schema-migrations';
import { writeThemePref } from '@/lib/theme-sync';
import { clearAndroidWidgetSnapshotSafe } from '@/plugins/finance-widgets';
import {
  SCHEMA_VERSION,
  generateSecureId,
  logEntry,
  isObj,
  sanitizeNotificationPrefs
} from "@/lib/sanitizers";
export * from "@/lib/sanitizers";


interface State extends SettingsSlice, AccountSlice, GoalSlice, DebtSlice, FixedSlice, TransactionSlice, BudgetSlice {
  ensureScheduledTransactions: () => void;

  saveReceiptFile: (receiptId: string, dataUrl: string) => Promise<string | undefined>;

  hasLocalData: () => boolean;
  exportData: (scopes?: ExportScopes) => string;
  importData: (json: string, scopes?: ExportScopes) => Promise<{ ok: boolean; error?: string; warnings?: string[] }>;
  migrateReceiptsInPlace: () => Promise<void>;
  cleanupOrphanReceipts: (deleteFiles?: boolean) => Promise<{ orphans: string[]; freedBytes: number }>;

  resetAll: () => void;
}

/** Selectable data sections for export/import. */
export interface ExportScopes {
  fixedItems?: boolean;
  transactions?: boolean;
  accounts?: boolean;
  goals?: boolean;
  goalFolders?: boolean;
  debts?: boolean;
  budgets?: boolean;
  changeLog?: boolean;
  theme?: boolean;
  profile?: boolean;
  // PII exclusion & anonymization options
  excludePII?: boolean;               // Exclude all personally identifiable information
  excludeBankDetails?: boolean;       // Exclude CLABE, bank name, holder name
  excludeEmail?: boolean;             // Exclude email from profile
  excludeReceipts?: boolean;          // Exclude receipt data URLs
  anonymizeSensitiveFields?: boolean; // Replace account/contact names & strip notes
}

export const ALL_SCOPES: Required<ExportScopes> = {
  fixedItems: true, transactions: true, goals: true, goalFolders: true, debts: true, budgets: true,
  changeLog: true, theme: true, profile: true, accounts: true,
  excludePII: false, excludeBankDetails: true, excludeEmail: true, excludeReceipts: false,
  anonymizeSensitiveFields: false,
};

export const useFinance = create<State>()(
  persist(
    (...a) => {
      const [set, get] = a;
      return {
        ...createSettingsSlice(...a),
        ...createAccountSlice(...a),
        ...createGoalSlice(...a),
        ...createDebtSlice(...a),
        ...createFixedSlice(...a),
        ...createTransactionSlice(...a),
        ...createBudgetSlice(...a),
        accounts: [
          { id: generateSecureId(), name: "Efectivo", type: "cash", initialBalance: 0, denominations: [] },
          { id: generateSecureId(), name: "Cuenta 1", type: "bank", initialBalance: 0 },
        ],

        hasLocalData: () => {
          const s = get();
          if (!s) return false;
          return ((s.transactions?.length ?? 0) + (s.fixedItems?.length ?? 0) + (s.goals?.length ?? 0) + (s.debts?.length ?? 0) + (s.goalFolders?.length ?? 0) + (s.budgets?.length ?? 0)) > 0;
        },

        ensureScheduledTransactions: () => {
          const s = get();
          for (const f of s.fixedItems) {
            try {
              const dueTxs = getDueOccurrencesForFixedItem(f, get().transactions);
              for (const tx of dueTxs) {
                get().addTx(tx);
              }
            } catch (err) {
              console.error("[FinanceStore] Error al registrar movimiento programado:", f.id, err);
            }
          }
        },

        exportData: (scopes) => {
          const s = get();
          const sc = { ...ALL_SCOPES, ...(scopes ?? {}) };
          const privacy = resolveExportPrivacy(scopes);
          const effectiveScopes: Required<ExportScopes> = { ...sc, ...privacy };
          const sanitized = applyExportPrivacy(
            {
              accounts: s.accounts,
              transactions: s.transactions,
              fixedItems: s.fixedItems,
              debts: s.debts,
              profile: s.profile,
            },
            privacy
          );
          const data: Record<string, unknown> = {};

          if (effectiveScopes.fixedItems) data.fixedItems = sanitized.fixedItems;
          if (effectiveScopes.transactions) data.transactions = sanitized.transactions;
          if (effectiveScopes.accounts) data.accounts = sanitized.accounts;
          if (effectiveScopes.goals) data.goals = s.goals;
          if (effectiveScopes.goalFolders) data.goalFolders = s.goalFolders;
          if (effectiveScopes.debts) data.debts = sanitized.debts;
          if (effectiveScopes.budgets) data.budgets = s.budgets;
          if (effectiveScopes.changeLog) data.changeLog = s.changeLog;
          if (effectiveScopes.theme) data.theme = s.theme;
          if (effectiveScopes.profile) data.profile = sanitized.profile;

          const payload = {
            app: "finance-pal",
            version: SCHEMA_VERSION,
            exportedAt: new Date().toISOString(),
            scopes: effectiveScopes,
            data,
          };
          // Audit log: data exported
          supabase.auth.getUser().then(({ data: authData }) => {
            const userId = authData?.user?.id;
            if (userId) {
              audit.dataExported(userId, Object.keys(sc).filter(k => sc[k as keyof typeof sc]));
            }
          }).catch((err) => {
            console.error('[FinanceStore] Audit dataExported failed:', err instanceof Error ? err.message : 'unknown_error');
          });

          return JSON.stringify(payload, null, 2);
        },

        importData: async (json, scopes) => {
          try {
            const validated = parseAndValidateImport(json);
            if (!validated.ok) {
              return { ok: false, error: validated.error };
            }
            const { data, warnings } = validated;
            const sc = { ...ALL_SCOPES, ...(scopes ?? {}) };
            const cur = get();
            const userId = (await supabase.auth.getUser()).data?.user?.id;
            if (userId) {
              audit.dataImported(userId, Object.keys(sc).filter(k => sc[k as keyof typeof sc]));
            }

            const fixedItems = sc.fixedItems && data.fixedItems ? data.fixedItems : cur.fixedItems;
            const transactions = sc.transactions && data.transactions ? data.transactions : cur.transactions;

            if (Capacitor.isNativePlatform() && Array.isArray(transactions)) {
              for (const tx of transactions) {
                if (typeof tx.receipt === "string" && tx.receipt.startsWith("data:")) {
                  const saved = await get().saveReceiptFile(tx.id, tx.receipt);
                  if (saved) tx.receipt = saved;
                }
              }
            }
            const accounts = sc.accounts && data.accounts ? data.accounts : cur.accounts;
            const goals = sc.goals && data.goals ? data.goals : cur.goals;
            const goalFolders = sc.goalFolders && data.goalFolders ? data.goalFolders : cur.goalFolders;
            const debts = sc.debts && data.debts ? data.debts : cur.debts;
            const budgets = sc.budgets && data.budgets ? data.budgets : cur.budgets;
            const changeLog = sc.changeLog && data.changeLog ? data.changeLog.slice(0, 500) : cur.changeLog;
            const theme = sc.theme && data.theme ? data.theme : cur.theme;
            const profile = sc.profile && data.profile ? data.profile : cur.profile;

            set({ fixedItems, transactions, accounts, goals, goalFolders, debts, budgets, changeLog, theme, profile });
            try { await get().migrateReceiptsInPlace(); } catch { /* ignore */ }
            return { ok: true, warnings };
          } catch {
            return { ok: false, error: "No se pudo procesar el archivo de respaldo." };
          }
        },

        migrateReceiptsInPlace: async () => {
          if (!Capacitor.isNativePlatform()) return;
          const s = get();
          const txs = s.transactions.slice();
          let changed = false;
          for (const tx of txs) {
            if (typeof tx.receipt === "string" && tx.receipt.startsWith("data:")) {
              const saved = await get().saveReceiptFile(tx.id, tx.receipt);
              if (saved) {
                tx.receipt = saved;
                changed = true;
              }
            }
          }
          if (changed) set(() => ({ transactions: txs }));
        },

        cleanupOrphanReceipts: async (deleteFiles = false) => {
          if (!Capacitor.isNativePlatform() || typeof Filesystem?.readdir !== 'function') return { orphans: [], freedBytes: 0 };
          try {
            const res = await Filesystem.readdir({ path: 'receipts', directory: Directory.Data });
            const files: string[] = Array.isArray((res as any).files) ? (res as any).files : (Array.isArray(res) ? res as any : []);
            const refs = new Set<string>();
            const s = get();
            for (const t of s.transactions) {
              if (typeof t.receipt === 'string') {
                const bn = t.receipt.includes('/') ? t.receipt.split('/').pop() as string : t.receipt;
                refs.add(bn);
              }
            }
            const orphans = files.filter((f) => !refs.has(f));
            let freed = 0;
            // gather sizes
            const sizes: Record<string, number> = {};
            for (const o of orphans) {
              try {
                const st = await Filesystem.stat({ path: `receipts/${o}`, directory: Directory.Data });
                const sz = typeof (st as any).size === 'number' ? (st as any).size : Number((st as any).size) || 0;
                sizes[o] = sz;
              } catch { sizes[o] = 0; }
            }
            const totalBytes = Object.values(sizes).reduce((a, b) => a + b, 0);
            if (deleteFiles && orphans.length > 0) {
              for (const o of orphans) {
                try {
                  await Filesystem.deleteFile({ path: `receipts/${o}`, directory: Directory.Data });
                  freed += sizes[o] || 0;
                } catch { /* ignore */ }
              }
              // record changeLog entry
              set((s2) => ({ changeLog: [logEntry("transaction", generateSecureId(), "update", `Eliminó ${orphans.length} recibos huérfanos, liberó ${(freed / 1024).toFixed(1)} KB`), ...s2.changeLog].slice(0, 500) }));
            }
            return { orphans, freedBytes: deleteFiles ? freed : totalBytes };
          } catch {
            return { orphans: [], freedBytes: 0 };
          }
        },

        resetAll: () => {
          const d = new Date();
          set({ fixedItems: [], transactions: [], goals: [], debts: [], budgets: [], changeLog: [], activeYear: d.getFullYear(), activeMonth: d.getMonth(), appSettings: { accentColor: 'emerald', compactMode: false, glassEffect: true, conflictResolved: false, notifications: DEFAULT_NOTIFICATION_PREFS, accessibility: DEFAULT_ACCESSIBILITY_SETTINGS } });
          void clearAndroidWidgetSnapshotSafe();
          // Audit log: all data deleted
          supabase.auth.getUser().then(({ data: authData }) => {
            const userId = authData?.user?.id;
            if (userId) {
              audit.dataDeleted(userId);
            }
          }).catch((err) => {
            console.error('[FinanceStore] Audit dataDeleted failed:', err instanceof Error ? err.message : 'unknown_error');
          });
        },
      };
    },
    {
      name: "migol-finanzas-v2",
      version: SCHEMA_VERSION,
      storage: {
        getItem: async (name: string) => {
          let data: any = null;
          
          if (isEncryptionAvailable()) {
            try {
              const decrypted = await loadEncryptedState(name);
              if (decrypted) {
                data = JSON.parse(decrypted);
              }
            } catch (e) {
              console.error('Failed to load encrypted state:', e);
            }
          }
          
          // Migration: if no encrypted data, check if there's legacy plaintext
          if (!data) {
            const item = localStorage.getItem(name);
            if (item) {
              try { 
                data = JSON.parse(item);
                // Clear the plaintext immediately after reading to migrate to encrypted-only
                localStorage.removeItem(name);
              } catch { /* ignore */ }
            }
          }

          // Restore receipts from IndexedDB
          if (data?.state) await restoreReceiptsFromIndexedDB(data.state);
          return data;
        },
        setItem: async (name: string, value: any) => {
          try {
            if (value?.state) await extractReceiptsToIndexedDB(value.state);
          } catch { /* ignore receipt extraction errors */ }
          
          const serialized = JSON.stringify(value);
          
          // Ensure we don't leave plaintext lying around
          localStorage.removeItem(name);
          
          if (isEncryptionAvailable()) {
            try {
              await saveEncryptedState(serialized, name);
            } catch (e) {
              console.error('Encrypted save failed:', e);
            }
          } else {
            console.error('Encryption not available, state cannot be saved securely');
            // We intentionally do not fallback to plaintext to ensure data at rest is protected
          }
        },
        removeItem: async (name: string) => {
          localStorage.removeItem(name);
          if (isEncryptionAvailable()) {
            await clearEncryptedState(name);
          }
        },
      } as any,
      migrate: async (state: any, fromVersion: number) => {
        if (!state) return state;

        // Run our comprehensive migration system
        const { data: migratedData, result } = await migrateData(
          { ...state, _meta: { schemaVersion: fromVersion } },
          {
            isNative: Capacitor.isNativePlatform(),
            timestamp: new Date().toISOString()
          }
        );

        // Surface only errors from migrations without verbose info logs
        if (result.migrated && result.errors.length > 0) {
          console.error('[Migration] Errors:', result.errors);
        }

        // Sanitize and validate against current schemas
        const sanitized = sanitizeMigratedData(migratedData);

        // Ensure all required fields exist with defaults
        const next = {
          fixedItems: [],
          transactions: [],
          goals: [],
          debts: [],
          goalFolders: [],

          ...sanitized,
        };

        return next;
      },
      merge: (persistedState: any, currentState: State): State => {
        if (!persistedState || typeof persistedState !== "object") {
          return currentState;
        }
        const persistedAppSettings = isObj(persistedState.appSettings)
          ? persistedState.appSettings
          : {};
        const mergedState = {
          ...currentState,
          ...persistedState,
          appSettings: {
            ...currentState.appSettings,
            ...persistedAppSettings,
            notifications: sanitizeNotificationPrefs(persistedAppSettings.notifications),
            accessibility: {
              ...DEFAULT_ACCESSIBILITY_SETTINGS,
              ...(isObj(persistedAppSettings.accessibility) ? persistedAppSettings.accessibility : {}),
            },
            customCategories: Array.isArray(persistedAppSettings.customCategories)
              ? persistedAppSettings.customCategories
              : (currentState.appSettings.customCategories ?? []),
          },
        };
        try {
          writeThemePref({
            theme: mergedState.theme,
            accentColor: mergedState.appSettings.accentColor,
          });
        } catch {
          /* ignore storage quota errors */
        }
        return mergedState;
      },
    }
  )
);

export function useFinanceHydrated(): boolean {
  const [hydrated, setHydrated] = useState<boolean>(() => {
    try {
      return useFinance.persist?.hasHydrated?.() ?? true;
    } catch {
      return true;
    }
  });

  useEffect(() => {
    try {
      if (useFinance.persist?.hasHydrated?.()) {
        setHydrated(true);
        return;
      }
      const unsub = useFinance.persist?.onFinishHydration?.(() => {
        setHydrated(true);
      });
      return () => {
        unsub?.();
      };
    } catch {
      setHydrated(true);
    }
  }, []);

  return hydrated;
}




