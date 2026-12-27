import { supabase, isSupabaseEnabled } from './supabase';
import { useSyncStore, type SyncMutation } from '@/store/sync-store';
import { rateLimiter, getClientIdentifier } from '@/lib/rate-limiter';
import { ErrorCodes, logger } from '@/lib/app-error';
import { syncPayloadSchemas, type SyncPayloadTable } from '@/lib/validators';

export const UPSERT_ORDER = [
  'accounts',
  'goal_folders',
  'goals',
  'fixed_items',
  'transactions',
  'debts',
  'debt_payments',
  'budgets',
] as const;

export type SyncTable = (typeof UPSERT_ORDER)[number];
export const DELETE_ORDER: readonly SyncTable[] = [...UPSERT_ORDER].reverse();

const ALLOWED_TABLES = new Set<string>(UPSERT_ORDER);
const MAX_RETRIES = 3;

const PAYLOAD_ALIASES: Record<SyncTable, Record<string, string>> = {
  accounts: {
    initialBalance: 'initial_balance', holderName: 'holder_name',
    creditCard: 'credit_card_meta', investment: 'investment_meta',
    createdAt: 'created_at', updatedAt: 'updated_at',
  },
  goal_folders: { parentId: 'parent_id', createdAt: 'created_at', updatedAt: 'updated_at' },
  goals: {
    purchaseUrl: 'purchase_url', folderId: 'folder_id',
    achievedAt: 'achieved_at', finalizedAt: 'finalized_at',
    surplusDispositions: 'surplus_dispositions',
    createdAt: 'created_at', updatedAt: 'updated_at',
  },
  fixed_items: {
    startDate: 'start_date', endDate: 'end_date', payDay: 'pay_day', payWeekDay: 'pay_week_day',
    paymentMethod: 'payment_method', accountId: 'account_id',
    createdAt: 'created_at', updatedAt: 'updated_at',
  },
  transactions: {
    paymentMethod: 'payment_method', fixedId: 'fixed_id', accountId: 'account_id',
    transferToAccountId: 'transfer_to_account_id', externalPayee: 'external_payee',
    isYield: 'is_yield', goalMeta: 'goal_meta', createdAt: 'created_at', updatedAt: 'updated_at',
  },
  debts: { dueDate: 'due_date', accountId: 'account_id', createdAt: 'created_at', updatedAt: 'updated_at' },
  debt_payments: {
    debtId: 'debt_id', paymentMethod: 'payment_method', accountId: 'account_id',
    transferToAccountId: 'transfer_to_account_id', externalPayee: 'external_payee',
    receipt: 'receipt_url', receiptUrl: 'receipt_url',
    createdAt: 'created_at', updatedAt: 'updated_at',
  },
  budgets: { alertThresholds: 'alert_thresholds', createdAt: 'created_at', updatedAt: 'updated_at' },
};

interface PendingOperation {
  table: SyncTable;
  key: string;
  mutation: SyncMutation;
  originalIds: string[];
}

interface PendingUpsert extends PendingOperation {
  payload: Record<string, unknown>;
}

interface PendingDelete extends PendingOperation {
  recordId: string;
}

type FailedQueueCapableStore = {
  moveToFailedMutation?: (mutation: SyncMutation, error?: string) => void;
};

// Per-user mutex map to prevent concurrent sync for same user
// Different users can sync concurrently without blocking each other
const processingLocks = new Map<string, boolean>();
const abortControllers = new Map<string, AbortController>();

function getUserLock(userId: string): boolean {
  return processingLocks.get(userId) ?? false;
}

function setUserLock(userId: string, locked: boolean): void {
  if (locked) {
    processingLocks.set(userId, true);
  } else {
    processingLocks.delete(userId);
  }
}

function setAbortController(userId: string, controller: AbortController | null): void {
  if (controller) {
    abortControllers.set(userId, controller);
  } else {
    abortControllers.delete(userId);
  }
}

function errorMessage(error: unknown): string {
  if (error && typeof error === 'object' && 'message' in error) {
    const msg = (error as { message?: unknown }).message;
    if (typeof msg === 'string') return msg;
  }
  return typeof error === 'string' ? error : 'Unknown sync error';
}

function getErrorStatus(error: unknown): number | undefined {
  if (!error || typeof error !== 'object') return undefined;
  const record = error as { status?: unknown; statusCode?: unknown; code?: unknown };
  for (const candidate of [record.status, record.statusCode]) {
    if (typeof candidate === 'number' && Number.isFinite(candidate)) return candidate;
  }
  if (typeof record.code === 'string' && /^\d{3}$/.test(record.code)) {
    return Number(record.code);
  }
  return undefined;
}

function isNonTransientError(error: unknown): boolean {
  const status = getErrorStatus(error);
  if (status === undefined) return false;
  return status >= 400 && status < 500 && status !== 408 && status !== 429;
}

function moveToFailedQueue(mutation: SyncMutation, reason: string): void {
  const state = useSyncStore.getState() as unknown as FailedQueueCapableStore;
  if (typeof state.moveToFailedMutation === 'function') {
    state.moveToFailedMutation(mutation, reason);
  }
}

function normalizeSyncPayload(
  table: SyncTable,
  payload: unknown,
): { ok: true; payload: Record<string, unknown> } | { ok: false; error: string } {
  if (typeof payload !== 'object' || payload === null || Array.isArray(payload)) {
    return { ok: false, error: 'Payload must be a plain object' };
  }
  const aliases = PAYLOAD_ALIASES[table];
  const normalized: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(payload)) {
    if (key === '__proto__' || key === 'constructor' || key === 'prototype') {
      return { ok: false, error: `Forbidden payload key: ${key}` };
    }
    if (table === 'debts' && key === 'payments') continue;
    const targetKey = key === 'userId' ? 'user_id' : (aliases[key] ?? key);
    normalized[targetKey] = value;
  }
  const result = syncPayloadSchemas[table as SyncPayloadTable].safeParse(normalized);
  if (!result.success) {
    const issue = result.error.issues[0];
    const path = issue?.path?.join('.') ?? 'payload';
    return { ok: false, error: `Invalid ${path}: ${issue?.message ?? 'invalid value'}` };
  }
  return { ok: true, payload: result.data as Record<string, unknown> };
}

function handleFailedOperation(op: PendingOperation, error: unknown): void {
  const state = useSyncStore.getState();
  for (const id of op.originalIds) state.removeMutation(id);

  const nextRetry = (op.mutation.retryCount ?? 0) + 1;
  const reason = errorMessage(error);
  if (isNonTransientError(error) || nextRetry >= MAX_RETRIES) {
    logger.error(`Sync mutation moved to failed queue for table ${op.table}`, ErrorCodes.SYNC_MUTATION_FAILED, {
      table: op.table, recordId: op.mutation.recordId, error: reason,
    });
    moveToFailedQueue({ ...op.mutation, retryCount: nextRetry }, reason);
    return;
  }

  logger.warn(`Sync mutation failed for table ${op.table}, retry ${nextRetry}/${MAX_RETRIES}`, {
    table: op.table, recordId: op.mutation.recordId, error: reason,
  });
  const { id: _id, createdAt: _createdAt, ...rest } = op.mutation;
  state.addMutation({ ...rest, retryCount: nextRetry });
}

function resolveMutationTable(mutation: SyncMutation): SyncTable | null {
  if (!ALLOWED_TABLES.has(mutation.table)) return null;
  return mutation.table as SyncTable;
}

function collectValidOperations(
  syncQueue: SyncMutation[],
  controller: AbortController,
): { upserts: Map<SyncTable, PendingUpsert[]>; deletes: Map<SyncTable, PendingDelete[]> } {
  const upserts = new Map<SyncTable, PendingUpsert[]>();
  const deletes = new Map<SyncTable, PendingDelete[]>();
  const deduped = new Map<string, { table: SyncTable; mutation: SyncMutation }>();
  const originalIdsByKey = new Map<string, string[]>();

  for (const m of syncQueue) {
    if (controller.signal.aborted) break;
    const table = resolveMutationTable(m);
    if (!table) {
      logger.warn('Discarding sync mutation for unsupported table', { table: m.table });
      moveToFailedQueue(m, 'Unsupported table');
      useSyncStore.getState().removeMutation(m.id);
      continue;
    }
    const key = `${table}:${m.recordId}`;
    const ids = originalIdsByKey.get(key) ?? [];
    ids.push(m.id);
    originalIdsByKey.set(key, ids);

    const existing = deduped.get(key);
    if (!existing) {
      deduped.set(key, { table, mutation: m });
    } else if (m.action === 'DELETE') {
      deduped.set(key, { table, mutation: m });
    } else if (existing.mutation.action === 'INSERT') {
      deduped.set(key, { table, mutation: { ...m, action: 'INSERT' } });
    } else {
      deduped.set(key, { table, mutation: m });
    }
  }

  for (const [key, { table, mutation }] of deduped.entries()) {
    const originalIds = originalIdsByKey.get(key) ?? [mutation.id];
    if (mutation.action === 'DELETE') {
      const list = deletes.get(table) ?? [];
      list.push({ table, key, mutation, recordId: mutation.recordId, originalIds });
      deletes.set(table, list);
      continue;
    }
    const validated = normalizeSyncPayload(table, mutation.payload);
    if (!validated.ok) {
      logger.error('Discarding sync mutation with invalid payload', ErrorCodes.SYNC_MUTATION_FAILED, {
        table, recordId: mutation.recordId, error: validated.error,
      });
      for (const id of originalIds) useSyncStore.getState().removeMutation(id);
      moveToFailedQueue(mutation, `Invalid payload: ${validated.error}`);
      continue;
    }
    const list = upserts.get(table) ?? [];
    list.push({ table, key, mutation, payload: validated.payload, originalIds });
    upserts.set(table, list);
  }

  return { upserts, deletes };
}

async function processUpsertTable(table: SyncTable, ops: PendingUpsert[], userId: string): Promise<void> {
  try {
    const rows = ops.map((op) => ({
      ...op.payload,
      id: op.mutation.recordId,
      user_id: userId,
    }));
    const { error } = await supabase.from(table).upsert(rows, { onConflict: 'id' });
    if (error) throw error;
    for (const op of ops) {
      for (const id of op.originalIds) useSyncStore.getState().removeMutation(id);
    }
  } catch (error) {
    logger.error(`Batch sync failed for table ${table}`, ErrorCodes.SYNC_MUTATION_FAILED, { error });
    for (const op of ops) handleFailedOperation(op, error);
  }
}

async function processDeleteTable(table: SyncTable, ops: PendingDelete[], userId: string): Promise<void> {
  try {
    const ids = ops.map((op) => op.recordId);
    const { error } = await supabase.from(table).delete().eq('user_id', userId).in('id', ids);
    if (error) throw error;
    for (const op of ops) {
      for (const id of op.originalIds) useSyncStore.getState().removeMutation(id);
    }
  } catch (error) {
    logger.error(`Batch delete failed for table ${table}`, ErrorCodes.SYNC_MUTATION_FAILED, { error });
    for (const op of ops) handleFailedOperation(op, error);
  }
}

export async function processSyncQueue(): Promise<void> {
  if (!isSupabaseEnabled) return;

  const { data: { session } } = await supabase.auth.getSession();
  if (!session) return;

  const userId = session.user.id;

  // Check per-user lock - don't block other users
  if (getUserLock(userId)) return;

  // Rate limit sync operations
  const clientId = getClientIdentifier();
  const rateLimitResult = await rateLimiter.checkLimit(clientId, 'sync');

  if (!rateLimitResult.allowed) {
    logger.warn('Sync rate limited, retry after: ' + rateLimitResult.retryAfter);
    if (rateLimitResult.retryAfter) {
      setTimeout(() => processSyncQueue(), rateLimitResult.retryAfter * 1000);
    }
    return;
  }

  const { syncQueue, setSyncing } = useSyncStore.getState();
  if (syncQueue.length === 0) return;

  setUserLock(userId, true);
  const controller = new AbortController();
  setAbortController(userId, controller);
  setSyncing(true);

  try {
    const { upserts, deletes } = collectValidOperations(syncQueue, controller);

    for (const table of UPSERT_ORDER) {
      if (controller.signal.aborted) break;
      const ops = upserts.get(table);
      if (ops && ops.length > 0) {
        await processUpsertTable(table, ops, userId);
      }
    }

    for (const table of DELETE_ORDER) {
      if (controller.signal.aborted) break;
      const ops = deletes.get(table);
      if (ops && ops.length > 0) {
        await processDeleteTable(table, ops, userId);
      }
    }
  } finally {
    setSyncing(false);
    setUserLock(userId, false);
    setAbortController(userId, null);
  }
}

export function setupSyncListener(): void {
  if (!isSupabaseEnabled) return;

  let debounceTimer: ReturnType<typeof setTimeout> | null = null;

  useSyncStore.subscribe(async (state) => {
    if (state.isSyncing) return;

    if (state.syncQueue.length > 0) {
      const { data: { session } } = await supabase.auth.getSession();
      if (session) {
        if (debounceTimer) clearTimeout(debounceTimer);
        debounceTimer = setTimeout(() => {
          processSyncQueue();
        }, 500);
      }
    }
  });

  window.addEventListener('online', () => {
    setTimeout(() => processSyncQueue(), 1000);
  });

  window.addEventListener('beforeunload', () => {
    // Abort all pending sync operations
    for (const controller of abortControllers.values()) {
      controller.abort();
    }
  });
}
