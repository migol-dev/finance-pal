import { supabase } from '@/lib/supabase';
import { AppError, ErrorCodes } from '@/lib/app-error';
import { DEFAULT_BUDGET_THRESHOLDS, type Budget } from '@/lib/finance';

// Capa de acceso a datos para presupuestos mensuales. Funciones puras contra Supabase SDK.
// NO importar React, NO importar hooks, NO importar Zustand.

export interface BudgetRow {
  id: string;
  user_id?: string;
  category: string;
  amount: number | string;
  period: string | null;
  alert_thresholds: number[] | null;
  archived: boolean | null;
  created_at?: string;
  updated_at?: string;
}

export interface BudgetInsertPayload {
  id: string;
  user_id: string;
  category: string;
  amount: number;
  period: 'monthly';
  alert_thresholds: number[];
  archived: boolean;
}

export type BudgetUpdatePayload = Partial<Omit<BudgetInsertPayload, 'id' | 'user_id'>>;

const BUDGET_COLS =
  'id, category, amount, period, alert_thresholds, archived, created_at, updated_at';

export function mapBudgetFromDb(row: BudgetRow): Budget {
  const nowIso = new Date().toISOString();
  return {
    id: row.id,
    category: row.category,
    amount: Number(row.amount),
    period: row.period === 'monthly' ? 'monthly' : 'monthly',
    alertThresholds:
      Array.isArray(row.alert_thresholds) && row.alert_thresholds.length > 0
        ? row.alert_thresholds
        : [...DEFAULT_BUDGET_THRESHOLDS],
    archived: Boolean(row.archived),
    createdAt: row.created_at ?? nowIso,
    updatedAt: row.updated_at ?? row.created_at ?? nowIso,
  };
}

function toInsertPayload(userId: string, budget: Budget): BudgetInsertPayload {
  return {
    id: budget.id,
    user_id: userId,
    category: budget.category,
    amount: budget.amount,
    period: budget.period,
    alert_thresholds:
      Array.isArray(budget.alertThresholds) && budget.alertThresholds.length > 0
        ? budget.alertThresholds
        : [...DEFAULT_BUDGET_THRESHOLDS],
    archived: Boolean(budget.archived),
  };
}

function toUpdatePayload(patch: Partial<Budget>): BudgetUpdatePayload {
  const payload: BudgetUpdatePayload = {};
  if ('category' in patch && patch.category !== undefined) payload.category = patch.category;
  if ('amount' in patch && patch.amount !== undefined) payload.amount = patch.amount;
  if ('period' in patch && patch.period !== undefined) payload.period = patch.period;
  if ('alertThresholds' in patch && patch.alertThresholds !== undefined) {
    payload.alert_thresholds = patch.alertThresholds;
  }
  if ('archived' in patch && patch.archived !== undefined) {
    payload.archived = patch.archived;
  }
  return payload;
}

export async function fetchBudgets(userId: string): Promise<Budget[]> {
  const { data, error } = await supabase
    .from('budgets')
    .select(BUDGET_COLS)
    .eq('user_id', userId)
    .order('created_at', { ascending: true });

  if (error) {
    throw new AppError(ErrorCodes.DB_QUERY_FAILED, 'Error fetching budgets', {
      originalError: error,
      context: { userId },
    });
  }

  return ((data ?? []) as BudgetRow[]).map(mapBudgetFromDb);
}

export async function insertBudget(userId: string, budget: Budget): Promise<void> {
  const { error } = await supabase.from('budgets').upsert(toInsertPayload(userId, budget));
  if (error) {
    throw new AppError(ErrorCodes.DB_INSERT_FAILED, 'Error inserting budget', {
      originalError: error,
      context: { userId, budgetId: budget.id },
    });
  }
}

export async function updateBudget(
  userId: string,
  id: string,
  patch: Partial<Budget>,
): Promise<void> {
  const { error } = await supabase
    .from('budgets')
    .update(toUpdatePayload(patch))
    .eq('id', id)
    .eq('user_id', userId);
  if (error) {
    throw new AppError(ErrorCodes.DB_UPDATE_FAILED, 'Error updating budget', {
      originalError: error,
      context: { userId, budgetId: id },
    });
  }
}

export async function deleteBudget(userId: string, id: string): Promise<void> {
  const { error } = await supabase
    .from('budgets')
    .delete()
    .eq('id', id)
    .eq('user_id', userId);
  if (error) {
    throw new AppError(ErrorCodes.DB_DELETE_FAILED, 'Error deleting budget', {
      originalError: error,
      context: { userId, budgetId: id },
    });
  }
}
