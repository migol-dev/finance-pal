import { StateCreator } from 'zustand';
import {
  DEFAULT_BUDGET_THRESHOLDS,
  type Budget,
  type ChangeLogEntry,
} from '@/lib/finance';
import { normalizeAlertThresholds } from '@/lib/budgets';
import { diffFields, generateSecureId, logEntry, validateAndThrow } from '@/lib/sanitizers';

export type NewBudgetInput = Omit<Budget, 'id' | 'createdAt' | 'updatedAt' | 'archived' | 'period' | 'alertThresholds'> & {
  id?: string;
  period?: 'monthly';
  alertThresholds?: number[];
  archived?: boolean;
  createdAt?: string;
  updatedAt?: string;
};

export interface BudgetSlice {
  budgets: Budget[];
  addBudget: (input: NewBudgetInput) => Budget;
  updateBudget: (id: string, patch: Partial<Budget>) => void;
  removeBudget: (id: string) => void;
  archiveBudget: (id: string, archived: boolean) => void;
}

type StoreState = BudgetSlice & {
  changeLog: ChangeLogEntry[];
};

export const createBudgetSlice: StateCreator<
  StoreState,
  [],
  [],
  BudgetSlice
> = (set, get) => ({
  budgets: [],

  addBudget: (input) => {
    const s = get();
    const nowIso = new Date().toISOString();
    const nv: Budget = {
      id: input.id ?? generateSecureId(),
      category: input.category.trim(),
      amount: input.amount,
      period: 'monthly',
      alertThresholds: normalizeAlertThresholds(input.alertThresholds ?? [...DEFAULT_BUDGET_THRESHOLDS]),
      archived: Boolean(input.archived),
      createdAt: input.createdAt ?? nowIso,
      updatedAt: input.updatedAt ?? nowIso,
    };

    validateAndThrow('budget', nv);

    set({
      budgets: [nv, ...s.budgets],
      changeLog: [
        logEntry('budget', nv.id, 'create', `Creó presupuesto "${nv.category}"`),
        ...s.changeLog,
      ].slice(0, 500),
    });

    return nv;
  },

  updateBudget: (id, patch) => {
    const s = get();
    const prev = s.budgets.find((b) => b.id === id);
    if (!prev) return;

    const cleanPatch: Partial<Budget> = { ...patch };
    if (typeof cleanPatch.category === 'string') {
      cleanPatch.category = cleanPatch.category.trim();
    }
    if (cleanPatch.alertThresholds !== undefined) {
      cleanPatch.alertThresholds = normalizeAlertThresholds(cleanPatch.alertThresholds);
    }
    cleanPatch.updatedAt = patch.updatedAt ?? new Date().toISOString();

    const merged: Budget = { ...prev, ...cleanPatch };
    validateAndThrow('budget', merged);
    const changes = diffFields(prev, cleanPatch);

    set({
      budgets: s.budgets.map((b) => (b.id === id ? merged : b)),
      changeLog: [
        logEntry('budget', id, 'update', `Editó presupuesto "${merged.category}"`, changes),
        ...s.changeLog,
      ].slice(0, 500),
    });
  },

  removeBudget: (id) => {
    const s = get();
    const prev = s.budgets.find((b) => b.id === id);
    set({
      budgets: s.budgets.filter((b) => b.id !== id),
      changeLog: [
        logEntry('budget', id, 'delete', `Eliminó presupuesto "${prev?.category ?? ''}"`),
        ...s.changeLog,
      ].slice(0, 500),
    });
  },

  archiveBudget: (id, archived) => {
    get().updateBudget(id, { archived });
  },
});
