import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { UseMutationResult } from '@tanstack/react-query';
import { useFinance } from '@/store/finance-store';
import type { NewBudgetInput } from '@/store/slices/budget-slice';
import { isSupabaseEnabled, supabase } from '@/lib/supabase';
import { financeKeys } from '@/lib/queryKeys';
import {
  deleteBudget,
  insertBudget,
  updateBudget as updateBudgetService,
} from '@/services/budgets.service';
import { useSyncStore } from '@/store/sync-store';
import type { Budget } from '@/lib/finance';

function isOffline(): boolean {
  return typeof navigator !== 'undefined' && !navigator.onLine;
}

export interface BudgetMutations {
  addBudget: UseMutationResult<void, Error, NewBudgetInput>;
  updateBudget: UseMutationResult<void, Error, { id: string; patch: Partial<Budget> }>;
  removeBudget: UseMutationResult<void, Error, string>;
  archiveBudget: UseMutationResult<void, Error, { id: string; archived: boolean }>;
}

export function useBudgetMutations(): BudgetMutations {
  const queryClient = useQueryClient();

  const addBudget = useMutation<void, Error, NewBudgetInput, { createdId?: string }>({
    mutationFn: async (_payload) => {
      const state = useFinance.getState();
      const budget = state.budgets[0];
      if (!budget) return;

      if (!isSupabaseEnabled || isOffline()) {
        useSyncStore
          .getState()
          .addMutation({ table: 'budgets', action: 'INSERT', recordId: budget.id, payload: budget });
        return;
      }

      const { data } = await supabase.auth.getUser();
      if (!data.user) throw new Error('No user');
      await insertBudget(data.user.id, budget);
    },
    onMutate: async (payload) => {
      const created = useFinance.getState().addBudget(payload);
      return { createdId: created.id };
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: financeKeys.budgets() });
    },
    onError: () => {
      queryClient.invalidateQueries({ queryKey: financeKeys.budgets() });
    },
  });

  const updateBudget = useMutation<void, Error, { id: string; patch: Partial<Budget> }>({
    mutationFn: async ({ id, patch }) => {
      if (!isSupabaseEnabled || isOffline()) {
        useSyncStore
          .getState()
          .addMutation({ table: 'budgets', action: 'UPDATE', recordId: id, payload: patch });
        return;
      }

      const { data } = await supabase.auth.getUser();
      if (!data.user) throw new Error('No user');
      await updateBudgetService(data.user.id, id, patch);
    },
    onMutate: async ({ id, patch }) => {
      useFinance.getState().updateBudget(id, patch);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: financeKeys.budgets() });
    },
    onError: () => {
      queryClient.invalidateQueries({ queryKey: financeKeys.budgets() });
    },
  });

  const removeBudget = useMutation<void, Error, string>({
    mutationFn: async (id) => {
      if (!isSupabaseEnabled || isOffline()) {
        useSyncStore
          .getState()
          .addMutation({ table: 'budgets', action: 'DELETE', recordId: id });
        return;
      }

      const { data } = await supabase.auth.getUser();
      if (!data.user) throw new Error('No user');
      await deleteBudget(data.user.id, id);
    },
    onMutate: async (id) => {
      useFinance.getState().removeBudget(id);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: financeKeys.budgets() });
    },
    onError: () => {
      queryClient.invalidateQueries({ queryKey: financeKeys.budgets() });
    },
  });

  const archiveBudget = useMutation<void, Error, { id: string; archived: boolean }>({
    mutationFn: async ({ id, archived }) => {
      if (!isSupabaseEnabled || isOffline()) {
        useSyncStore
          .getState()
          .addMutation({ table: 'budgets', action: 'UPDATE', recordId: id, payload: { archived } });
        return;
      }

      const { data } = await supabase.auth.getUser();
      if (!data.user) throw new Error('No user');
      await updateBudgetService(data.user.id, id, { archived });
    },
    onMutate: async ({ id, archived }) => {
      useFinance.getState().archiveBudget(id, archived);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: financeKeys.budgets() });
    },
    onError: () => {
      queryClient.invalidateQueries({ queryKey: financeKeys.budgets() });
    },
  });

  return { addBudget, updateBudget, removeBudget, archiveBudget };
}
