import { supabase } from '@/lib/supabase';
import { AppError, ErrorCodes } from '@/lib/app-error';
import { mapAccountFromDb } from '@/services/accounts.service';
import { mapTransactionFromDb } from '@/services/transactions.service';
import { mapFixedItemFromDb } from '@/services/fixedItems.service';
import { mapGoalFromDb } from '@/services/goals.service';
import { mapGoalFolderFromDb } from '@/services/goalFolders.service';
import { mapDebtFromDb } from '@/services/debts.service';
import { mapBudgetFromDb } from '@/services/budgets.service';
import { fetchUserSettings, upsertUserSettings } from '@/services/settings.service';
import type {
  Account,
  Transaction,
  FixedItem,
  Goal,
  GoalFolder,
  Debt,
  Budget,
  ThemeMode,
  UserProfile,
  NotificationPreferences,
} from '@/lib/finance';
// NO importar React, NO importar hooks, NO importar Zustand

// Resultado completo de una descarga desde la nube
export interface CloudSnapshot {
  accounts: Account[];
  transactions: Transaction[];
  fixedItems: FixedItem[];
  goals: Goal[];
  goalFolders: GoalFolder[];
  debts: Debt[];
  budgets?: Budget[];
}

// Resultado de settings remotos
export interface CloudSettings {
  theme: ThemeMode;
  profile: UserProfile;
  notificationPrefs?: NotificationPreferences;
}

// Resultado del sync masivo a la nube
export interface CloudSyncResult {
  /** Número total de registros sincronizados con éxito */
  syncedCount: number;
  /** Número total de registros obsoletos podados de la nube */
  prunedCount?: number;
  /** True si se abortó por detectar estado local vacío frente a datos remotos existentes */
  abortedEmptyLocal?: boolean;
  /** Errores por entidad (vacío si todo OK) */
  errors: Array<{ entity: string; message: string }>;
}

// Input del sync masivo (snapshot local del store)
export interface CloudSyncInput {
  userId: string;
  accounts: Account[];
  transactions: Transaction[];
  fixedItems: FixedItem[];
  goals: Goal[];
  goalFolders: GoalFolder[];
  debts: Debt[];
  budgets?: Budget[];
  theme: ThemeMode;
  profile: UserProfile;
  notificationPrefs?: NotificationPreferences;
  /** Debe ser true explícitamente si se desea podar la nube estando todo vacío localmente */
  forceEmptySync?: boolean;
}

/**
 * Descarga todas las entidades de Supabase para el userId dado.
 * Usa los mappers existentes de cada servicio por entidad.
 * Lanza AppError(ErrorCodes.DB_QUERY_FAILED) si alguna de las 6 consultas falla.
 *
 * Internamente usa Promise.all([
 *   supabase.from('accounts')...,
 *   supabase.from('transactions')...,
 *   supabase.from('fixed_items')...,
 *   supabase.from('goals')...,
 *   supabase.from('debts')...,
 *   supabase.from('goal_folders')...,
 * ])
 * y aplica los mappers de cada servicio correspondiente.
 */
function isMissingTableError(err: { code?: string; message?: string } | null | undefined): boolean {
  if (!err) return false;
  const code = err.code ?? '';
  return code === '42P01' || code === 'PGRST205' || /does not exist|schema cache/i.test(err.message ?? '');
}

export async function downloadAllFromCloud(
  userId: string
): Promise<CloudSnapshot> {
  const [
    accountsRes,
    txRes,
    fixedRes,
    goalsRes,
    debtsRes,
    foldersRes,
    budgetsRes,
  ] = await Promise.all([
    supabase.from('accounts').select('id, name, type, initial_balance, currency, denominations, clabe, bank, holder_name, credit_card_meta, investment_meta').eq('user_id', userId).order('created_at', { ascending: true }),
    supabase.from('transactions_safe').select('id, type, category, concept, amount, date, note, icon, payment_method, fixed_id, account_id, transfer_to_account_id, external_payee, receipt, installments, is_yield, goal_meta').eq('user_id', userId).order('date', { ascending: false }),
    supabase.from('fixed_items').select('id, type, category, concept, amount, frequency, active, note, start_date, end_date, priority, pay_day, pay_week_day, icon, payment_method, account_id').eq('user_id', userId).order('created_at', { ascending: false }),
    supabase.from('goals').select('id, name, description, target, saved, emoji, color, deadline, icon, purchase_url, contributions, pinned, folder_id, achieved_at, finalized_at, surplus_dispositions, created_at').eq('user_id', userId).order('created_at', { ascending: false }),
    supabase.from('debts').select('id, person, concept, amount, date, due_date, note, icon, account_id, payments:debt_payments(id, amount, date, note, payment_method, account_id, transfer_to_account_id, external_payee, receipt_url)').eq('user_id', userId).order('created_at', { ascending: false }),
    supabase.from('goal_folders').select('id, name, color, icon, parent_id, "order", created_at').eq('user_id', userId).order('"order"', { ascending: true }),
    supabase.from('budgets').select('id, category, amount, period, alert_thresholds, archived, created_at, updated_at').eq('user_id', userId).order('created_at', { ascending: true }),
  ]);

  const budgetsError = isMissingTableError(budgetsRes.error) ? null : budgetsRes.error;

  if (accountsRes.error || txRes.error || fixedRes.error || goalsRes.error || debtsRes.error || foldersRes.error || budgetsError) {
    throw new AppError(ErrorCodes.DB_QUERY_FAILED, 'Error descargando datos masivos', {
      context: { userId, accounts: accountsRes.error, tx: txRes.error, fixed: fixedRes.error, goals: goalsRes.error, debts: debtsRes.error, folders: foldersRes.error, budgets: budgetsError },
    });
  }

  return {
    accounts: (accountsRes.data ?? []).map((r: any) => mapAccountFromDb(r)),
    transactions: (txRes.data ?? []).map((r: any) => mapTransactionFromDb(r)),
    fixedItems: (fixedRes.data ?? []).map((r: any) => mapFixedItemFromDb(r)),
    goals: (goalsRes.data ?? []).map((r: any) => mapGoalFromDb(r)),
    goalFolders: (foldersRes.data ?? []).map((r: any) => mapGoalFolderFromDb(r)),
    debts: (debtsRes.data ?? []).map((r: any) => mapDebtFromDb(r)),
    budgets: budgetsRes.error ? [] : (budgetsRes.data ?? []).map((r: any) => mapBudgetFromDb(r)),
  };
}

const PRUNE_ORDER_TABLES = [
  'debt_payments',
  'debts',
  'transactions',
  'fixed_items',
  'budgets',
  'goals',
  'goal_folders',
  'accounts',
] as const;

export async function hasRemoteDataForUser(userId: string): Promise<{ hasData: boolean; error?: string }> {
  const checks = await Promise.all(
    ['accounts', 'transactions', 'fixed_items', 'goals', 'goal_folders', 'debts', 'budgets'].map(async (table) => {
      const res = await supabase
        .from(table)
        .select('id', { count: 'exact', head: true })
        .eq('user_id', userId);
      return { table, res };
    }),
  );

  for (const { table, res } of checks) {
    if (res.error) {
      if (table === 'budgets' && isMissingTableError(res.error)) continue;
      return { hasData: false, error: `Error verificando datos remotos en ${table}: ${res.error.message}` };
    }
    const count = typeof res.count === 'number' ? res.count : Array.isArray(res.data) ? res.data.length : 0;
    if (count > 0) {
      return { hasData: true };
    }
  }

  return { hasData: false };
}

const UPSERT_CHUNK_SIZE = 200;

function isSyncableReceiptRef(value: string | undefined): value is string {
  if (!value) return false;
  return !value.startsWith('__receipt:') && !value.startsWith('data:');
}

async function upsertRowsInChunks(
  table: string,
  rows: Array<Record<string, unknown>>,
  errors: Array<{ entity: string; message: string }>,
): Promise<number> {
  let synced = 0;
  for (let i = 0; i < rows.length; i += UPSERT_CHUNK_SIZE) {
    const chunk = rows.slice(i, i + UPSERT_CHUNK_SIZE);
    const payload = chunk.length === 1 ? chunk[0] : chunk;
    const { error } = await supabase.from(table).upsert(payload);
    if (error) errors.push({ entity: table, message: error.message });
    else synced += chunk.length;
  }
  return synced;
}

async function pruneStaleTableIds(
  table: string,
  userId: string,
  localIds: Set<string>,
  errors: Array<{ entity: string; message: string }>,
): Promise<number> {
  const { data, error } = await supabase.from(table).select('id').eq('user_id', userId);
  if (error) {
    if (table === 'budgets' && isMissingTableError(error)) return 0;
    errors.push({ entity: `${table}:prune`, message: error.message });
    return 0;
  }

  const staleIds = (data ?? [])
    .map((row: { id?: unknown }) => (typeof row?.id === 'string' ? row.id : ''))
    .filter((id) => id.length > 0 && !localIds.has(id));

  let pruned = 0;
  for (let i = 0; i < staleIds.length; i += 100) {
    const chunk = staleIds.slice(i, i + 100);
    const { error: delErr } = await supabase
      .from(table)
      .delete()
      .eq('user_id', userId)
      .in('id', chunk);
    if (delErr) {
      errors.push({ entity: `${table}:prune`, message: delErr.message });
      return pruned;
    }
    pruned += chunk.length;
  }

  return pruned;
}

/**
 * Sincroniza de forma atómica (upsert-then-prune con guardia de estado vacío)
 * todas las entidades del usuario hacia Supabase.
 *
 * Fase 1: Upsert en orden seguro por llaves foráneas (parents -> children).
 * Fase 2: Poda de IDs remotos obsoletos scoped por `user_id`, ejecutada ÚNICAMENTE
 *         cuando la Fase 1 termina con `errors.length === 0`.
 * Guardia vacío: Si el snapshot local no contiene entidades y `forceEmptySync` no es true,
 *         aborta antes de modificar datos cuando existen registros remotos.
 */
export async function syncAllToCloud(
  input: CloudSyncInput
): Promise<CloudSyncResult> {
  let syncedCount = 0;
  let prunedCount = 0;
  const errors: Array<{ entity: string; message: string }> = [];
  const { userId } = input;

  const budgets = input.budgets ?? [];
  const isLocalEmpty =
    input.accounts.length === 0 &&
    input.transactions.length === 0 &&
    input.fixedItems.length === 0 &&
    input.goals.length === 0 &&
    input.goalFolders.length === 0 &&
    input.debts.length === 0 &&
    budgets.length === 0;

  if (isLocalEmpty && !input.forceEmptySync) {
    const remoteCheck = await hasRemoteDataForUser(userId);
    if (remoteCheck.error) {
      return {
        syncedCount: 0,
        prunedCount: 0,
        abortedEmptyLocal: true,
        errors: [{ entity: 'empty_local_guard', message: remoteCheck.error }],
      };
    }
    if (remoteCheck.hasData) {
      return {
        syncedCount: 0,
        prunedCount: 0,
        abortedEmptyLocal: true,
        errors: [
          {
            entity: 'empty_local_guard',
            message:
              'Sincronización abortada: el estado local está vacío mientras existen datos en la nube.',
          },
        ],
      };
    }
  }

  // Phase 1: Upsert in FK-safe order (parents first), batched in chunks per table
  syncedCount += await upsertRowsInChunks('accounts', input.accounts.map((a) => ({
    id: a.id, user_id: userId, name: a.name, type: a.type,
    initial_balance: a.initialBalance, currency: a.currency,
    clabe: a.clabe, bank: a.bank, holder_name: a.holderName,
    denominations: a.denominations,
    credit_card_meta: a.creditCard ?? null,
    investment_meta: a.investment ?? null,
  })), errors);

  syncedCount += await upsertRowsInChunks('goal_folders', input.goalFolders.map((f) => ({
    id: f.id, user_id: userId, name: f.name, color: f.color,
    icon: f.icon, parent_id: f.parentId, "order": f.order,
  })), errors);

  syncedCount += await upsertRowsInChunks('goals', input.goals.map((g) => ({
    id: g.id, user_id: userId, name: g.name, description: g.description ?? null,
    target: g.target, saved: g.saved, emoji: g.emoji, color: g.color,
    icon: g.icon ?? null, deadline: g.deadline ?? null,
    purchase_url: g.purchaseUrl ?? null,
    contributions: g.contributions ?? [], pinned: g.pinned ?? false,
    folder_id: g.folderId ?? null,
    achieved_at: g.achievedAt ?? null,
    finalized_at: g.finalizedAt ?? null,
    surplus_dispositions: g.surplusDispositions ?? [],
  })), errors);

  syncedCount += await upsertRowsInChunks('fixed_items', input.fixedItems.map((f) => ({
    id: f.id, user_id: userId, type: f.type, category: f.category,
    concept: f.concept, amount: f.amount, frequency: f.frequency,
    active: f.active, note: f.note, start_date: f.startDate,
    end_date: f.endDate, priority: f.priority, pay_day: f.payDay,
    pay_week_day: f.payWeekDay, icon: f.icon,
    payment_method: f.paymentMethod, account_id: f.accountId,
  })), errors);

  syncedCount += await upsertRowsInChunks('transactions', input.transactions.map((tx) => ({
    id: tx.id, user_id: userId, type: tx.type, category: tx.category,
    concept: tx.concept, amount: tx.amount, date: tx.date,
    note: tx.note, icon: tx.icon, payment_method: tx.paymentMethod,
    fixed_id: tx.fixedId, account_id: tx.accountId,
    transfer_to_account_id: tx.transferToAccountId,
    external_payee: tx.externalPayee,
    receipt: isSyncableReceiptRef(tx.receipt) ? tx.receipt : null,
    installments: tx.installments ?? null,
    is_yield: tx.isYield ?? false,
    goal_meta: tx.goalMeta ?? null,
  })), errors);

  // Debts first, then their payments (FK-safe chunk order)
  for (let i = 0; i < input.debts.length; i += UPSERT_CHUNK_SIZE) {
    const debtChunk = input.debts.slice(i, i + UPSERT_CHUNK_SIZE);
    const debtRows = debtChunk.map((debt) => ({
      id: debt.id, user_id: userId, person: debt.person,
      concept: debt.concept, amount: debt.amount, date: debt.date,
      due_date: debt.dueDate, note: debt.note, icon: debt.icon,
      account_id: debt.accountId,
    }));
    const debtPayload = debtRows.length === 1 ? debtRows[0] : debtRows;
    const { error: debtErr } = await supabase.from('debts').upsert(debtPayload);
    if (debtErr) {
      errors.push({ entity: 'debts', message: debtErr.message });
      continue;
    }
    syncedCount += debtRows.length;
    const paymentRows = debtChunk.flatMap((debt) =>
      debt.payments.map((p) => {
        const pay: Record<string, unknown> = {
          id: p.id, debt_id: debt.id, user_id: userId,
          amount: p.amount, date: p.date, note: p.note,
          payment_method: p.paymentMethod,
        };
        if (p.accountId) pay.account_id = p.accountId;
        if (p.transferToAccountId) pay.transfer_to_account_id = p.transferToAccountId;
        if (p.externalPayee) pay.external_payee = p.externalPayee;
        if (isSyncableReceiptRef(p.receipt)) pay.receipt_url = p.receipt;
        return pay;
      }),
    );
    syncedCount += await upsertRowsInChunks('debt_payments', paymentRows, errors);
  }

  syncedCount += await upsertRowsInChunks('budgets', budgets.map((b) => ({
    id: b.id,
    user_id: userId,
    category: b.category,
    amount: b.amount,
    period: b.period,
    alert_thresholds: b.alertThresholds,
    archived: b.archived,
  })), errors);

  // 1.7 Settings
  try {
    await upsertUserSettings(userId, {
      theme: input.theme,
      profile: input.profile,
      notificationPrefs: input.notificationPrefs,
    });
  } catch (error: any) {
    errors.push({ entity: 'user_settings', message: error?.message ?? 'Error upserting settings' });
  }

  // Phase 2: Prune stale remote IDs ONLY if Phase 1 had zero errors
  if (errors.length === 0) {
    const localIdsByTable: Record<(typeof PRUNE_ORDER_TABLES)[number], Set<string>> = {
      debt_payments: new Set(input.debts.flatMap((d) => d.payments.map((p) => p.id))),
      debts: new Set(input.debts.map((d) => d.id)),
      transactions: new Set(input.transactions.map((t) => t.id)),
      fixed_items: new Set(input.fixedItems.map((f) => f.id)),
      budgets: new Set(budgets.map((b) => b.id)),
      goals: new Set(input.goals.map((g) => g.id)),
      goal_folders: new Set(input.goalFolders.map((gf) => gf.id)),
      accounts: new Set(input.accounts.map((a) => a.id)),
    };

    for (const table of PRUNE_ORDER_TABLES) {
      prunedCount += await pruneStaleTableIds(table, userId, localIdsByTable[table], errors);
    }
  }

  return { syncedCount, prunedCount, errors };
}

/**
 * Carga theme, profile y notificationPrefs del usuario desde user_settings.
 * Delega a fetchUserSettings de settings.service.ts.
 * Retorna null si no hay registro aún.
 */
export async function loadSettingsFromCloud(
  userId: string
): Promise<CloudSettings | null> {
  const settings = await fetchUserSettings(userId);
  if (!settings) return null;
  return {
    theme: settings.theme,
    profile: settings.profile,
    notificationPrefs: settings.notificationPrefs,
  };
}

export async function fetchCloudRecordCounts(userId: string): Promise<{ txs: number; items: number }> {
  const [txRes, fixedRes, goalsRes, debtsRes, foldersRes, budgetsRes] = await Promise.all([
    supabase.from('transactions').select('id', { count: 'exact', head: true }).eq('user_id', userId),
    supabase.from('fixed_items').select('id', { count: 'exact', head: true }).eq('user_id', userId),
    supabase.from('goals').select('id', { count: 'exact', head: true }).eq('user_id', userId),
    supabase.from('debts').select('id', { count: 'exact', head: true }).eq('user_id', userId),
    supabase.from('goal_folders').select('id', { count: 'exact', head: true }).eq('user_id', userId),
    supabase.from('budgets').select('id', { count: 'exact', head: true }).eq('user_id', userId),
  ]);
  return {
    txs: txRes.count ?? 0,
    items:
      (fixedRes.count ?? 0) +
      (goalsRes.count ?? 0) +
      (debtsRes.count ?? 0) +
      (foldersRes.count ?? 0) +
      (budgetsRes.count ?? 0),
  };
}

