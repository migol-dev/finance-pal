import { StateCreator } from 'zustand';
import { Goal, GoalFolder, Transaction, Account, ChangeLogEntry } from '@/lib/finance';
import { validateAndThrow, generateSecureId, logEntry, diffFields } from '@/lib/sanitizers';
import { resolvePaymentMethodForAccount } from '@/lib/payment-method-rules';
import { getDescendantFolderIds } from '@/components/metas/goal-helpers';

export interface GoalSlice {
    goals: Goal[];
    goalFolders: GoalFolder[];

    addGoal: (g: Omit<Goal, 'id'>) => void;
    updateGoal: (id: string, p: Partial<Goal>) => void;
    removeGoal: (id: string) => void;
    contributeGoal: (id: string, amount: number, date?: string, accountId?: string, txId?: string) => void;

    addGoalFolder: (f: Omit<GoalFolder, 'id'>) => void;
    updateGoalFolder: (id: string, p: Partial<GoalFolder>) => void;
    removeGoalFolder: (id: string) => void;
    reorderGoalFolders: (folders: GoalFolder[]) => void;
}

type StoreState = GoalSlice & {
    accounts: Account[];
    transactions: Transaction[];
    changeLog: ChangeLogEntry[];
};

export const createGoalSlice: StateCreator<
    StoreState,
    [],
    [],
    GoalSlice
> = (set, get) => ({
    goals: [],
    goalFolders: [],

    addGoal: (g) => {
        const s = get();
        const nv = {
            ...g,
            id: generateSecureId(),
            createdAt: g.createdAt ?? new Date().toISOString(),
            contributions:
                g.contributions ??
                (g.saved > 0
                    ? [{ id: generateSecureId(), date: new Date().toISOString(), amount: g.saved }]
                    : []),
        } as Goal;

        validateAndThrow('goal', nv);

        const nextGoals = nv.pinned
            ? [nv, ...s.goals.map((x) => ({ ...x, pinned: false }))]
            : [nv, ...s.goals];

        set({
            goals: nextGoals,
            changeLog: [logEntry('goal', nv.id, 'create', `Creó meta "${nv.name}"`), ...s.changeLog].slice(0, 500),
        });
    },

    updateGoal: (idv, p) => {
        const s = get();
        const prev = s.goals.find((x) => x.id === idv);
        if (!prev) return;
        const ch = diffFields(prev, p);
        const merged = { ...prev, ...p };

        validateAndThrow('goal', merged);

        let nextGoals = s.goals.map((x) => (x.id === idv ? { ...x, ...p } : x));
        if (p.pinned === true) {
            nextGoals = nextGoals.map((x) => (x.id === idv ? { ...x, pinned: true } : { ...x, pinned: false }));
        }

        set({
            goals: nextGoals,
            changeLog: [logEntry('goal', idv, 'update', `Editó meta "${prev.name}"`, ch), ...s.changeLog].slice(0, 500),
        });
    },

    removeGoal: (idv) => {
        const s = get();
        const prev = s.goals.find((x) => x.id === idv);
        set({
            goals: s.goals.filter((x) => x.id !== idv),
            changeLog: [logEntry('goal', idv, 'delete', `Eliminó meta "${prev?.name ?? ''}"`), ...s.changeLog].slice(0, 500),
        });
    },

    contributeGoal: (idv, amount, date, accountId, providedTxId) =>
        set((s) => {
            if (!Number.isFinite(amount) || amount === 0 || Math.abs(amount) > 1e12) return s;
            const g = s.goals.find((x) => x.id === idv);
            if (!g) return s;
            const actualDelta = amount < 0 ? Math.max(-g.saved, amount) : amount;
            if (actualDelta === 0) return s;

            const txId = providedTxId ?? generateSecureId();
            const when = date ?? new Date().toISOString();
            const entry = { id: generateSecureId(), date: when, amount: actualDelta };
            const acc = s.accounts.find((a) => a.id === accountId);
            const method = resolvePaymentMethodForAccount(acc);
            const newTx: Transaction = {
                id: txId,
                type: actualDelta >= 0 ? 'saving' : 'income',
                category: 'Meta',
                concept: `${actualDelta >= 0 ? 'Aporte' : 'Retiro'} ${g.name}`,
                amount: Math.abs(actualDelta),
                date: when,
                accountId,
                paymentMethod: method,
            };
            validateAndThrow('transaction', newTx);

            return {
                goals: s.goals.map((x) =>
                    x.id === idv
                        ? {
                            ...x,
                            saved: Math.max(0, x.saved + actualDelta),
                            contributions: [...(x.contributions ?? []), entry],
                        }
                        : x
                ),
                transactions: [newTx, ...s.transactions],
                changeLog: [
                    logEntry(
                        'goal',
                        idv,
                        'update',
                        `${actualDelta >= 0 ? 'Aportó' : 'Retiró'} ${Math.abs(actualDelta)} a "${g.name}"`,
                        [{ field: 'saved', from: g.saved, to: g.saved + actualDelta }]
                    ),
                    ...s.changeLog,
                ].slice(0, 500),
            };
        }),

    addGoalFolder: (f) => {
        const s = get();
        const nv = {
            ...f,
            id: generateSecureId(),
            createdAt: f.createdAt ?? new Date().toISOString(),
        } as GoalFolder;

        validateAndThrow('goalFolder', nv);

        set({
            goalFolders: [nv, ...s.goalFolders],
            changeLog: [logEntry('goal', nv.id, 'create', `Creó carpeta "${nv.name}"`), ...s.changeLog].slice(0, 500),
        });
    },

    updateGoalFolder: (idv, p) => {
        const s = get();
        const prev = s.goalFolders.find((x) => x.id === idv);
        if (!prev) return;
        const ch = diffFields(prev, p);
        const merged = { ...prev, ...p };

        validateAndThrow('goalFolder', merged);

        set({
            goalFolders: s.goalFolders.map((x) => (x.id === idv ? { ...x, ...p } : x)),
            changeLog: [logEntry('goal', idv, 'update', `Editó carpeta "${prev.name}"`, ch), ...s.changeLog].slice(0, 500),
        });
    },

    removeGoalFolder: (idv) => {
        const s = get();
        const prev = s.goalFolders.find((x) => x.id === idv);
        const removedIds = getDescendantFolderIds(s.goalFolders, idv);
        const nextGoals = s.goals.map((g) =>
            g.folderId && removedIds.has(g.folderId) ? { ...g, folderId: undefined } : g
        );
        const nextFolders = s.goalFolders.filter((x) => !removedIds.has(x.id));

        set({
            goalFolders: nextFolders,
            goals: nextGoals,
            changeLog: [logEntry('goal', idv, 'delete', `Eliminó carpeta "${prev?.name ?? ''}"`), ...s.changeLog].slice(0, 500),
        });
    },

    reorderGoalFolders: (folders) => set({ goalFolders: folders }),
});
