/**
 * Schema Migration System
 * Handles automatic migration of local/cloud data between schema versions
 * Version history:
 * v1 - Initial schema
 * v2 - Added accounts, fixed_items
 * v3 - Added goals, debts
 * v4 - Added goalFolders, folderId on goals, receipt on debt_payments
 * v5 - Added encrypted storage, audit logging, MFA support
 * v6 - Removed legacy uiVersion preference (V2-only UI)
 * v7 - Added monthly category budgets
 * v8 - Added credit card metadata, MSI installments and investment metadata
 * v9 - Added goal spending redemption metadata, achievedAt, finalizedAt and surplusDispositions
 */
import { 
  Currency, 
  AppSettings, 
  DEFAULT_NOTIFICATION_PREFS,
  DEFAULT_ACCESSIBILITY_SETTINGS
} from '@/lib/finance';
import {
  sanitizeNotificationPrefs,
  sanitizeCreditCardMeta,
  sanitizeInvestmentMeta,
  sanitizeInstallmentMeta,
  sanitizeGoalSpendMeta,
  sanitizeGoalSurplusDispositions,
} from '@/lib/sanitizers';

export const CURRENT_SCHEMA_VERSION = 9;

interface MigrationContext {
  userId?: string;
  isNative: boolean;
  timestamp: string;
}

interface MigrationResult {
  success: boolean;
  migrated: boolean;
  fromVersion: number;
  toVersion: number;
  warnings: string[];
  errors: string[];
}

/**
 * Migration functions - each handles upgrade from version N to N+1
 */
const migrations: Record<number, (data: any, ctx: MigrationContext) => Promise<any>> = {
  // v1 -> v2: Add accounts and fixed_items structure
  1: async (data) => {
    return {
      ...data,
      accounts: data.accounts ?? [],
      fixedItems: data.fixed_items ?? data.fixedItems ?? [],
      transactions: data.transactions ?? [],
      goals: data.goals ?? [],
      debts: data.debts ?? [],
      changeLog: data.changeLog ?? [],
      theme: data.theme ?? 'light',
      profile: data.profile ?? { name: '', currency: 'MXN' as Currency },
      appSettings: data.appSettings ?? getDefaultAppSettings(),
      _meta: { ...data._meta, schemaVersion: 2 }
    };
  },

  // v2 -> v3: Add goals and debts with proper structure
  2: async (data) => {
    return {
      ...data,
      goals: (data.goals ?? []).map((g: any) => ({
        ...g,
        emoji: g.emoji ?? '🎯',
        color: g.color ?? 'gradient-primary',
        contributions: g.contributions ?? [],
        saved: g.saved ?? 0,
        pinned: g.pinned ?? false,
        createdAt: g.createdAt ?? g.created_at ?? new Date().toISOString(),
      })),
      debts: (data.debts ?? []).map((d: any) => ({
        ...d,
        payments: d.payments ?? [],
        accountId: d.account_id ?? d.accountId,
        dueDate: d.due_date ?? d.dueDate,
        createdAt: d.created_at ?? new Date().toISOString(),
      })),
      _meta: { ...data._meta, schemaVersion: 3 }
    };
  },

  // v3 -> v4: Add goalFolders and folderId on goals
  3: async (data) => {
    return {
      ...data,
      goalFolders: data.goalFolders ?? [],
      goals: (data.goals ?? []).map((g: any) => ({
        ...g,
        folderId: g.folder_id ?? g.folderId,
        contributions: Array.isArray(g.contributions) ? g.contributions : [],
      })),
      debts: (data.debts ?? []).map((d: any) => ({
        ...d,
        payments: Array.isArray(d.payments) ? d.payments : [],
      })),
      _meta: { ...data._meta, schemaVersion: 4 }
    };
  },

  // v4 -> v5: Add encrypted receipts, audit fields, MFA, notifications
  4: async (data) => {
    return {
      ...data,
      transactions: (data.transactions ?? []).map((t: any) => ({
        ...t,
        receipt: t.receipt ?? undefined,
        paymentMethod: t.payment_method ?? t.paymentMethod ?? undefined,
        transferToAccountId: t.transfer_to_account_id ?? t.transferToAccountId,
        externalPayee: t.external_payee ?? t.externalPayee,
      })),
      debts: (data.debts ?? []).map((d: any) => ({
        ...d,
        payments: (d.payments ?? []).map((p: any) => ({
          ...p,
          paymentMethod: p.payment_method ?? p.paymentMethod ?? undefined,
          accountId: p.account_id ?? p.accountId,
          transferToAccountId: p.transfer_to_account_id ?? p.transferToAccountId,
          externalPayee: p.external_payee ?? p.externalPayee,
        })),
      })),
      accounts: (data.accounts ?? []).map((a: any) => ({
        ...a,
        initialBalance: a.initial_balance ?? a.initialBalance ?? 0,
        denominations: a.denominations ?? [],
        clabe: a.clabe,
        bank: a.bank,
        holderName: a.holder_name ?? a.holderName,
      })),
      fixedItems: (data.fixedItems ?? []).map((f: any) => ({
        ...f,
        startDate: f.start_date ?? f.startDate,
        endDate: f.end_date ?? f.endDate,
        payDay: f.pay_day ?? f.payDay,
        payWeekDay: f.pay_week_day ?? f.payWeekDay,
        paymentMethod: f.payment_method ?? f.paymentMethod,
        accountId: f.account_id ?? f.accountId,
      })),
      appSettings: {
        ...getDefaultAppSettings(),
        ...data.appSettings,
        notifications: sanitizeNotificationPrefs(data.appSettings?.notifications),
      },
      _meta: { ...data._meta, schemaVersion: 5 }
    };
  },

  // v5 -> v6: Remove legacy uiVersion preference (V2-only UI)
  5: async (data) => {
    const nextAppSettings = { ...getDefaultAppSettings(), ...(data.appSettings ?? {}) } as Record<string, unknown>;
    delete nextAppSettings.uiVersion;
    return {
      ...data,
      appSettings: nextAppSettings,
      _meta: { ...data._meta, schemaVersion: 6 },
    };
  },

  // v6 -> v7: Add monthly category budgets
  6: async (data) => {
    return {
      ...data,
      budgets: Array.isArray(data.budgets) ? data.budgets : [],
      _meta: { ...data._meta, schemaVersion: 7 },
    };
  },

  // v7 -> v8: Credit card / investment metadata, MSI installments and credit alert defaults
  7: async (data) => {
    const accounts = (Array.isArray(data.accounts) ? data.accounts : []).map((a: any) => {
      const next = { ...a };
      if ("creditCard" in next) {
        const creditCard = sanitizeCreditCardMeta(next.creditCard);
        if (creditCard) next.creditCard = creditCard;
        else delete next.creditCard;
      }
      if ("investment" in next) {
        const investment = sanitizeInvestmentMeta(next.investment);
        if (investment) next.investment = investment;
        else delete next.investment;
      }
      return next;
    });
    const transactions = (Array.isArray(data.transactions) ? data.transactions : []).map((t: any) => {
      const next = { ...t };
      if ("installments" in next) {
        const installments = sanitizeInstallmentMeta(next.installments);
        if (installments) next.installments = installments;
        else delete next.installments;
      }
      if ("isYield" in next) next.isYield = next.isYield === true;
      return next;
    });
    const notifications = sanitizeNotificationPrefs(data.appSettings?.notifications);
    return {
      ...data,
      accounts,
      transactions,
      appSettings: {
        ...getDefaultAppSettings(),
        ...(data.appSettings ?? {}),
        notifications: {
          ...notifications,
          creditCardReminders: notifications.creditCardReminders ?? true,
          creditCardUpcomingDays: notifications.creditCardUpcomingDays ?? [5, 2, 0],
        },
      },
      _meta: { ...data._meta, schemaVersion: 8 },
    };
  },

  // v8 -> v9: Goal spending redemption metadata, achievedAt, finalizedAt & surplusDispositions
  8: async (data, ctx) => {
    const goals = (Array.isArray(data.goals) ? data.goals : []).map((g: any) => {
      const saved = typeof g.saved === 'number' ? g.saved : 0;
      const target = typeof g.target === 'number' ? g.target : 0;
      const achievedAt = g.achievedAt ?? g.achieved_at ?? (target > 0 && saved >= target ? ctx.timestamp : undefined);
      const finalizedAt = g.finalizedAt ?? g.finalized_at ?? undefined;
      const surplusDispositions = sanitizeGoalSurplusDispositions(
        g.surplusDispositions ?? g.surplus_dispositions,
      );
      return {
        ...g,
        ...(achievedAt ? { achievedAt } : {}),
        ...(finalizedAt ? { finalizedAt } : {}),
        ...(surplusDispositions ? { surplusDispositions } : {}),
      };
    });
    const transactions = (Array.isArray(data.transactions) ? data.transactions : []).map((t: any) => {
      const next = { ...t };
      if ("goalMeta" in next || "goal_meta" in next) {
        const goalMeta = sanitizeGoalSpendMeta(next.goalMeta ?? next.goal_meta);
        if (goalMeta) next.goalMeta = goalMeta;
        else delete next.goalMeta;
        delete next.goal_meta;
      }
      return next;
    });
    return {
      ...data,
      goals,
      transactions,
      _meta: { ...data._meta, schemaVersion: 9 },
    };
  },
};

/**
 * Default app settings
 */
function getDefaultAppSettings(): AppSettings {
  return {
    accentColor: 'emerald',
    compactMode: false,
    glassEffect: true,
    conflictResolved: false,
    notifications: DEFAULT_NOTIFICATION_PREFS,
    accessibility: DEFAULT_ACCESSIBILITY_SETTINGS,
  };
}

/**
 * Run all pending migrations on data
 */
export async function migrateData(
  data: any, 
  ctx: MigrationContext
): Promise<{ data: any; result: MigrationResult }> {
  const warnings: string[] = [];
  const errors: string[] = [];
  
  // Detect current version
  const currentVersion = data._meta?.schemaVersion ?? 1;
  let migratedData = { ...data, _meta: data._meta ?? {} };
  let migrated = false;

  if (currentVersion >= CURRENT_SCHEMA_VERSION) {
    return { 
      data: migratedData, 
      result: { success: true, migrated: false, fromVersion: currentVersion, toVersion: CURRENT_SCHEMA_VERSION, warnings, errors }
    };
  }

  // Run migrations sequentially
  for (let v = currentVersion; v < CURRENT_SCHEMA_VERSION; v++) {
    const migration = migrations[v];
    if (!migration) {
      errors.push(`No migration found for version ${v} -> ${v + 1}`);
      break;
    }
    
    try {
      warnings.push(`Migrating schema v${v} -> v${v + 1}`);
      migratedData = await migration(migratedData, ctx);
      migrated = true;
    } catch (e) {
      errors.push(`Migration v${v} -> v${v + 1} failed: ${e}`);
      break;
    }
  }

  // Ensure _meta exists
  migratedData._meta = {
    ...migratedData._meta,
    schemaVersion: CURRENT_SCHEMA_VERSION,
    lastMigratedAt: new Date().toISOString(),
    migrationCount: (migratedData._meta.migrationCount ?? 0) + (migrated ? 1 : 0),
  };

  return { data: migratedData, result: { success: errors.length === 0, migrated, fromVersion: currentVersion, toVersion: CURRENT_SCHEMA_VERSION, warnings, errors } };
}

/**
 * Merge local and cloud data intelligently (no overwrite, merge by ID)
 */
export function mergeLocalCloudData<T extends { id: string }>(
  local: T[],
  cloud: T[],
  options: { preferNewer?: boolean } = {}
): T[] {
  const merged = new Map<string, T>();

  // Add cloud data first
  for (const item of cloud) {
    merged.set(item.id, item);
  }

  // Merge local data
  for (const item of local) {
    const existing = merged.get(item.id);
    if (!existing) {
      merged.set(item.id, item);
    } else if (options.preferNewer) {
      // Compare updated_at or created_at timestamps
      const localTime = new Date((item as any).updated_at ?? (item as any).created_at ?? 0).getTime();
      const cloudTime = new Date((existing as any).updated_at ?? (existing as any).created_at ?? 0).getTime();
      if (localTime > cloudTime) {
        merged.set(item.id, item);
      }
    } else {
      // Keep local by default (user's pending changes)
      merged.set(item.id, item);
    }
  }

  return Array.from(merged.values());
}

/**
 * Sanitize and validate migrated data against current schemas
 */
export function sanitizeMigratedData(data: any): any {
  const sanitized: any = {};
  
  // Sanitize arrays
  const arrays = ['accounts', 'transactions', 'fixedItems', 'goals', 'debts', 'goalFolders', 'budgets', 'changeLog'];
  for (const key of arrays) {
    sanitized[key] = Array.isArray(data[key]) ? data[key] : [];
  }

  // Ensure required objects
  sanitized.theme = data.theme ?? 'light';
  sanitized.profile = data.profile ?? { name: '', currency: 'MXN' };
  const rawAppSettings = { ...(data.appSettings ?? {}) };
  delete rawAppSettings.uiVersion;
  sanitized.appSettings = {
    ...getDefaultAppSettings(),
    ...rawAppSettings,
    notifications: sanitizeNotificationPrefs(data.appSettings?.notifications),
    accessibility: {
      ...DEFAULT_ACCESSIBILITY_SETTINGS,
      ...(data.appSettings?.accessibility ?? {}),
    },
  };

  // Fix common issues
  sanitized.goals = sanitized.goals.map((g: any) => ({
    ...g,
    folderId: g.folderId ?? g.folder_id,
    contributions: Array.isArray(g.contributions) ? g.contributions : [],
    saved: typeof g.saved === 'number' ? g.saved : 0,
    achievedAt: g.achievedAt ?? g.achieved_at,
    finalizedAt: g.finalizedAt ?? g.finalized_at,
    surplusDispositions: sanitizeGoalSurplusDispositions(g.surplusDispositions ?? g.surplus_dispositions),
  }));

  sanitized.debts = sanitized.debts.map((d: any) => ({
    ...d,
    payments: Array.isArray(d.payments) ? d.payments : [],
    accountId: d.accountId ?? d.account_id,
  }));

  sanitized.transactions = sanitized.transactions.map((t: any) => ({
    ...t,
    receipt: t.receipt,
    paymentMethod: t.paymentMethod ?? t.payment_method ?? undefined,
    installments: sanitizeInstallmentMeta(t.installments),
    isYield: typeof t.isYield === 'boolean' ? t.isYield : undefined,
    goalMeta: sanitizeGoalSpendMeta(t.goalMeta ?? t.goal_meta),
  }));

  sanitized.accounts = sanitized.accounts.map((a: any) => ({
    ...a,
    initialBalance: typeof a.initialBalance === 'number' ? a.initialBalance : 
                    typeof a.initial_balance === 'number' ? a.initial_balance : 0,
    denominations: Array.isArray(a.denominations) ? a.denominations : [],
    creditCard: sanitizeCreditCardMeta(a.creditCard),
    investment: sanitizeInvestmentMeta(a.investment),
  }));

  return sanitized;
}

export { CURRENT_SCHEMA_VERSION as SCHEMA_VERSION };
