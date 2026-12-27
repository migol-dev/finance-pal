import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { UseMutationResult } from '@tanstack/react-query';
import { useFinance } from '@/store/finance-store';
import { isSupabaseEnabled } from '@/lib/supabase';
import { financeKeys } from '@/lib/queryKeys';
import { updateGoal, deleteGoal, insertGoal, addGoalContribution as addGoalContributionService } from '@/services/goals.service';
import { insertTransaction } from '@/services/transactions.service';
import { supabase } from '@/lib/supabase';
import { useSyncStore } from '@/store/sync-store';
import type { Goal } from '@/lib/finance';
import type { FinalizeGoalInput, SpendFromGoalInput } from '@/store/slices/goal-slice';

// (useSyncStore solo para encolar mutations offline)

function isOffline(): boolean {
  return typeof navigator !== 'undefined' && !navigator.onLine;
}

export interface ContributeToGoalInput {
  id: string;
  amount: number;
  date?: string;
  accountId?: string;
  txId?: string;
}

const pendingContributionTxIds = new WeakMap<ContributeToGoalInput, string>();

function resolveContributionTxId(input: ContributeToGoalInput): string {
  if (input.txId) return input.txId;
  let existing = pendingContributionTxIds.get(input);
  if (!existing) {
    existing = crypto.randomUUID();
    pendingContributionTxIds.set(input, existing);
  }
  return existing;
}

export interface GoalMutations {
  addGoal: UseMutationResult<void, Error, Omit<Goal, 'id'>>;
  updateGoal: UseMutationResult<void, Error, { id: string; patch: Partial<Goal> }>;
  removeGoal: UseMutationResult<void, Error, string>;
  contributeToGoal: UseMutationResult<void, Error, ContributeToGoalInput>;
  spendFromGoal: UseMutationResult<string | null, Error, SpendFromGoalInput>;
  finalizeGoal: UseMutationResult<void, Error, FinalizeGoalInput>;
  reopenGoal: UseMutationResult<void, Error, string>;
}

const pendingSpendIds = new WeakMap<SpendFromGoalInput, { txId: string; linkedCardPaymentTxId?: string; dispositionId: string; targetContributionId: string }>();
const pendingFinalizeIds = new WeakMap<FinalizeGoalInput, { dispositionId: string; targetContributionId: string }>();

function resolveSpendIds(input: SpendFromGoalInput) {
  let ids = pendingSpendIds.get(input);
  if (!ids) {
    ids = {
      txId: input.txId ?? crypto.randomUUID(),
      linkedCardPaymentTxId: input.linkedCardPaymentTxId ?? crypto.randomUUID(),
      dispositionId: input.dispositionId ?? crypto.randomUUID(),
      targetContributionId: input.targetContributionId ?? crypto.randomUUID(),
    };
    pendingSpendIds.set(input, ids);
  }
  return ids;
}

function resolveFinalizeIds(input: FinalizeGoalInput) {
  let ids = pendingFinalizeIds.get(input);
  if (!ids) {
    ids = {
      dispositionId: input.dispositionId ?? crypto.randomUUID(),
      targetContributionId: input.targetContributionId ?? crypto.randomUUID(),
    };
    pendingFinalizeIds.set(input, ids);
  }
  return ids;
}

export function useGoalMutations(): GoalMutations {
  const queryClient = useQueryClient();

  const addGoal = useMutation<void, Error, Omit<Goal, 'id'>>({
    mutationFn: async (_payload) => {
      const state = useFinance.getState();
      const goal = state.goals[0];
      
      if (!isSupabaseEnabled || isOffline()) {
        useSyncStore
          .getState()
          .addMutation({ table: 'goals', action: 'INSERT', recordId: goal.id, payload: goal });
        return;
      }
      
      const { data } = await supabase.auth.getUser();
      if (!data.user) throw new Error('No user');
      
      await insertGoal(data.user.id, goal);
    },
    onMutate: async (payload) => {
      await useFinance.getState().addGoal(payload);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: financeKeys.goals() });
    },
    onError: () => {
      queryClient.invalidateQueries({ queryKey: financeKeys.goals() });
    },
  });

  const updateGoalMutation = useMutation<void, Error, { id: string; patch: Partial<Goal> }>({
    mutationFn: async ({ id, patch }) => {
      if (!isSupabaseEnabled || isOffline()) {
        useSyncStore
          .getState()
          .addMutation({ table: 'goals', action: 'UPDATE', recordId: id, payload: patch });
        return;
      }
      const { data } = await supabase.auth.getUser();
      if (!data.user) throw new Error("No user");
      await updateGoal(data.user.id, id, patch);
    },
    onMutate: async ({ id, patch }) => {
      await useFinance.getState().updateGoal(id, patch);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: financeKeys.goals() });
    },
    onError: () => {
      queryClient.invalidateQueries({ queryKey: financeKeys.goals() });
    },
  });

  const removeGoal = useMutation<void, Error, string>({
    mutationFn: async (id) => {
      if (!isSupabaseEnabled || isOffline()) {
        useSyncStore.getState().addMutation({ table: 'goals', action: 'DELETE', recordId: id });
        return;
      }
      const { data } = await supabase.auth.getUser();
      if (!data.user) throw new Error("No user");
      await deleteGoal(data.user.id, id);
    },
    onMutate: async (id) => {
      await useFinance.getState().removeGoal(id);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: financeKeys.goals() });
    },
    onError: () => {
      queryClient.invalidateQueries({ queryKey: financeKeys.goals() });
    },
  });

  const contributeToGoal = useMutation<void, Error, ContributeToGoalInput>({
    mutationFn: async (input) => {
      const state = useFinance.getState();
      const updatedGoal = state.goals.find(g => g.id === input.id);
      const goalName = updatedGoal?.name ?? 'Meta';
      const txId = resolveContributionTxId(input);

      if (!isSupabaseEnabled || isOffline()) {
        if (updatedGoal) {
           useSyncStore.getState().addMutation({ 
             table: 'goals', 
             action: 'UPDATE', 
             recordId: updatedGoal.id, 
             payload: { saved: updatedGoal.saved, contributions: updatedGoal.contributions } 
           });
        }

        const method = input.accountId ? (input.amount >= 0 ? 'transfer' : 'cash') : 'cash';
        useSyncStore.getState().addMutation({
          table: 'transactions',
          action: 'INSERT',
          recordId: txId,
          payload: {
            id: txId,
            type: input.amount >= 0 ? 'saving' : 'income',
            category: 'Meta',
            concept: `${input.amount >= 0 ? 'Aporte' : 'Retiro'} ${goalName}`,
            amount: Math.abs(input.amount),
            date: input.date ?? new Date().toISOString(),
            account_id: input.accountId,
            payment_method: method,
          }
        });
        return;
      }

      const { data } = await supabase.auth.getUser();
      if (!data.user) throw new Error('No user');

      await addGoalContributionService(data.user.id, input.id, {
        ...input,
        txId,
        goalName,
      });
    },
    onMutate: async (input) => {
      const txId = resolveContributionTxId(input);
      useFinance.getState().contributeGoal(input.id, input.amount, input.date, input.accountId, txId);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: financeKeys.goals() });
      queryClient.invalidateQueries({ queryKey: financeKeys.transactions() });
    },
    onError: () => {
      queryClient.invalidateQueries({ queryKey: financeKeys.goals() });
      queryClient.invalidateQueries({ queryKey: financeKeys.transactions() });
    },
  });

  const spendFromGoal = useMutation<string | null, Error, SpendFromGoalInput>({
    mutationFn: async (input) => {
      const ids = resolveSpendIds(input);
      const state = useFinance.getState();
      const tx = state.transactions.find((t) => t.id === ids.txId);
      const linkedPayIds =
        tx?.goalMeta?.linkedCardPaymentTxIds?.length
          ? tx.goalMeta.linkedCardPaymentTxIds
          : tx?.goalMeta?.linkedCardPaymentTxId
            ? [tx.goalMeta.linkedCardPaymentTxId]
            : [];
      const linkedPayTxs = linkedPayIds
        .map((id) => state.transactions.find((t) => t.id === id))
        .filter((t): t is NonNullable<typeof t> => Boolean(t));
      const updatedGoal = state.goals.find((g) => g.id === input.goalId);
      const targetGoal = input.surplusTargetGoalId
        ? state.goals.find((g) => g.id === input.surplusTargetGoalId)
        : undefined;

      if (!tx) return null;

      const enqueuePending = (ops: Array<{ table: 'transactions' | 'goals'; action: 'INSERT' | 'UPDATE'; recordId: string; payload: unknown }>) => {
        const sync = useSyncStore.getState();
        for (const op of ops) sync.addMutation(op);
      };

      const ops: Array<{ table: 'transactions' | 'goals'; action: 'INSERT' | 'UPDATE'; recordId: string; payload: unknown }> = [
        { table: 'transactions', action: 'INSERT', recordId: tx.id, payload: tx },
        ...linkedPayTxs.map((payTx) => ({
          table: 'transactions' as const,
          action: 'INSERT' as const,
          recordId: payTx.id,
          payload: payTx,
        })),
      ];
      if (updatedGoal) {
        ops.push({
          table: 'goals',
          action: 'UPDATE',
          recordId: updatedGoal.id,
          payload: {
            achievedAt: updatedGoal.achievedAt,
            finalizedAt: updatedGoal.finalizedAt,
            surplusDispositions: updatedGoal.surplusDispositions,
          },
        });
      }
      if (targetGoal && input.finalizeAfter && input.surplusAction === 'transfer_to_goal') {
        ops.push({
          table: 'goals',
          action: 'UPDATE',
          recordId: targetGoal.id,
          payload: {
            saved: targetGoal.saved,
            achievedAt: targetGoal.achievedAt,
            contributions: targetGoal.contributions,
          },
        });
      }

      if (!isSupabaseEnabled || isOffline()) {
        enqueuePending(ops);
        return tx.id;
      }

      const { data } = await supabase.auth.getUser();
      if (!data.user) throw new Error('No user');

      let completed = 0;
      try {
        await insertTransaction(data.user.id, tx);
        completed += 1;
        for (const payTx of linkedPayTxs) {
          await insertTransaction(data.user.id, payTx);
          completed += 1;
        }
        if (updatedGoal) {
          await updateGoal(data.user.id, updatedGoal.id, {
            achievedAt: updatedGoal.achievedAt,
            finalizedAt: updatedGoal.finalizedAt,
            surplusDispositions: updatedGoal.surplusDispositions,
          });
          completed += 1;
        }
        if (targetGoal && input.finalizeAfter && input.surplusAction === 'transfer_to_goal') {
          await updateGoal(data.user.id, targetGoal.id, {
            saved: targetGoal.saved,
            achievedAt: targetGoal.achievedAt,
            contributions: targetGoal.contributions,
          });
          completed += 1;
        }
      } catch (err) {
        // Encola operaciones restantes para garantizar eventual consistencia si falla a mitad de camino
        enqueuePending(ops.slice(completed));
        throw err;
      }
      return tx.id;
    },
    onMutate: async (input) => {
      const ids = resolveSpendIds(input);
      useFinance.getState().spendFromGoal({ ...input, ...ids });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: financeKeys.goals() });
      queryClient.invalidateQueries({ queryKey: financeKeys.transactions() });
    },
    onError: () => {
      queryClient.invalidateQueries({ queryKey: financeKeys.goals() });
      queryClient.invalidateQueries({ queryKey: financeKeys.transactions() });
    },
  });

  const finalizeGoal = useMutation<void, Error, FinalizeGoalInput>({
    mutationFn: async (input) => {
      const state = useFinance.getState();
      const goal = state.goals.find((g) => g.id === input.goalId);
      const targetGoal = input.surplusTargetGoalId
        ? state.goals.find((g) => g.id === input.surplusTargetGoalId)
        : undefined;
      if (!goal) return;

      if (!isSupabaseEnabled || isOffline()) {
        const sync = useSyncStore.getState();
        sync.addMutation({
          table: 'goals', action: 'UPDATE', recordId: goal.id,
          payload: { achievedAt: goal.achievedAt, finalizedAt: goal.finalizedAt, surplusDispositions: goal.surplusDispositions },
        });
        if (targetGoal && input.surplusAction === 'transfer_to_goal') {
          sync.addMutation({
            table: 'goals', action: 'UPDATE', recordId: targetGoal.id,
            payload: { saved: targetGoal.saved, achievedAt: targetGoal.achievedAt, contributions: targetGoal.contributions },
          });
        }
        return;
      }

      const { data } = await supabase.auth.getUser();
      if (!data.user) throw new Error('No user');
      const sync = useSyncStore.getState();
      let goalUpdated = false;
      try {
        await updateGoal(data.user.id, goal.id, {
          achievedAt: goal.achievedAt,
          finalizedAt: goal.finalizedAt,
          surplusDispositions: goal.surplusDispositions,
        });
        goalUpdated = true;
        if (targetGoal && input.surplusAction === 'transfer_to_goal') {
          await updateGoal(data.user.id, targetGoal.id, {
            saved: targetGoal.saved,
            achievedAt: targetGoal.achievedAt,
            contributions: targetGoal.contributions,
          });
        }
      } catch (err) {
        if (!goalUpdated) {
          sync.addMutation({
            table: 'goals', action: 'UPDATE', recordId: goal.id,
            payload: { achievedAt: goal.achievedAt, finalizedAt: goal.finalizedAt, surplusDispositions: goal.surplusDispositions },
          });
        }
        if (targetGoal && input.surplusAction === 'transfer_to_goal') {
          sync.addMutation({
            table: 'goals', action: 'UPDATE', recordId: targetGoal.id,
            payload: { saved: targetGoal.saved, achievedAt: targetGoal.achievedAt, contributions: targetGoal.contributions },
          });
        }
        throw err;
      }
    },
    onMutate: async (input) => {
      const ids = resolveFinalizeIds(input);
      useFinance.getState().finalizeGoal({ ...input, ...ids });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: financeKeys.goals() });
    },
    onError: () => {
      queryClient.invalidateQueries({ queryKey: financeKeys.goals() });
    },
  });

  const reopenGoal = useMutation<void, Error, string>({
    mutationFn: async (goalId) => {
      if (!isSupabaseEnabled || isOffline()) {
        useSyncStore.getState().addMutation({
          table: 'goals', action: 'UPDATE', recordId: goalId,
          payload: { finalizedAt: null },
        });
        return;
      }
      const { data } = await supabase.auth.getUser();
      if (!data.user) throw new Error('No user');
      await updateGoal(data.user.id, goalId, { finalizedAt: undefined });
    },
    onMutate: async (goalId) => {
      useFinance.getState().reopenGoal(goalId);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: financeKeys.goals() });
    },
    onError: () => {
      queryClient.invalidateQueries({ queryKey: financeKeys.goals() });
    },
  });

  return { addGoal, updateGoal: updateGoalMutation, removeGoal, contributeToGoal, spendFromGoal, finalizeGoal, reopenGoal };
}
