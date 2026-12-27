import { StateCreator } from 'zustand';
import {
    Goal, GoalFolder, GoalContribution, GoalSurplusDisposition,
    Transaction, Account, ChangeLogEntry, InstallmentMeta, IconRef, PaymentMethod,
    analyzeGoalFundingPool, allocateAccountReleases, buildGoalSpendMeta, toCents, fromCents,
} from '@/lib/finance';
import { validateAndThrow, generateSecureId, logEntry, diffFields } from '@/lib/sanitizers';
import { resolvePaymentMethodForAccount, resolveTransferPaymentMethod } from '@/lib/payment-method-rules';
import { getDescendantFolderIds } from '@/components/metas/goal-helpers';

export interface SpendFromGoalInput {
    goalId: string;
    concept: string;
    amount: number;
    category: string;
    date: string;
    accountId?: string;
    paymentMethod?: PaymentMethod;
    note?: string;
    icon?: IconRef;
    receipt?: string;
    installments?: InstallmentMeta;
    countInBudget?: boolean;
    creditCardSettlement?: "release_to_liquid" | "pay_card_now";
    finalizeAfter?: boolean;
    surplusAction?: "return_to_account" | "transfer_to_goal" | "keep";
    surplusAccountId?: string;
    surplusTargetGoalId?: string;
    txId?: string;
    linkedCardPaymentTxId?: string;
    linkedCardPaymentTxIds?: string[];
    dispositionId?: string;
    targetContributionId?: string;
}

export interface FinalizeGoalInput {
    goalId: string;
    date?: string;
    surplusAction: "return_to_account" | "transfer_to_goal" | "none";
    surplusAccountId?: string;
    surplusTargetGoalId?: string;
    dispositionId?: string;
    targetContributionId?: string;
}

export interface GoalSlice {
    goals: Goal[];
    goalFolders: GoalFolder[];

    addGoal: (g: Omit<Goal, 'id'>) => void;
    updateGoal: (id: string, p: Partial<Goal>) => void;
    removeGoal: (id: string) => void;
    contributeGoal: (id: string, amount: number, date?: string, accountId?: string, txId?: string) => void;
    spendFromGoal: (input: SpendFromGoalInput) => { txId: string; linkedCardPaymentTxId?: string; linkedCardPaymentTxIds?: string[] } | null;
    finalizeGoal: (input: FinalizeGoalInput) => void;
    reopenGoal: (goalId: string) => void;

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
        const nowIso = new Date().toISOString();
        const nv = {
            ...g,
            id: generateSecureId(),
            createdAt: g.createdAt ?? nowIso,
            achievedAt: g.achievedAt ?? (g.target > 0 && g.saved >= g.target ? nowIso : undefined),
            contributions:
                g.contributions ??
                (g.saved > 0
                    ? [{ id: generateSecureId(), date: nowIso, amount: g.saved }]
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
        if (!merged.achievedAt && merged.target > 0 && merged.saved >= merged.target) {
            merged.achievedAt = new Date().toISOString();
        }

        validateAndThrow('goal', merged);

        let nextGoals = s.goals.map((x) => (x.id === idv ? { ...x, ...p, ...(merged.achievedAt && !x.achievedAt ? { achievedAt: merged.achievedAt } : {}) } : x));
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
            const entry: GoalContribution = {
                id: generateSecureId(),
                date: when,
                amount: actualDelta,
                ...(accountId ? { accountId } : {}),
                txId,
            };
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
            const nextSaved = Math.max(0, g.saved + actualDelta);
            const nextAchievedAt = g.achievedAt ?? (g.target > 0 && nextSaved >= g.target ? when : undefined);

            return {
                goals: s.goals.map((x) =>
                    x.id === idv
                        ? {
                            ...x,
                            saved: nextSaved,
                            ...(nextAchievedAt ? { achievedAt: nextAchievedAt } : {}),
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
                        [{ field: 'saved', from: g.saved, to: nextSaved }]
                    ),
                    ...s.changeLog,
                ].slice(0, 500),
            };
        }),

    spendFromGoal: (input) => {
        const s = get();
        const goal = s.goals.find((x) => x.id === input.goalId);
        if (!goal || !Number.isFinite(input.amount) || input.amount <= 0) return null;

        const payingAcc = s.accounts.find((a) => a.id === input.accountId);
        const isCardPayNow =
            payingAcc?.type === 'credit_card' &&
            input.creditCardSettlement === 'pay_card_now' &&
            !input.installments;

        const txId = input.txId ?? generateSecureId();
        const built = buildGoalSpendMeta({
            goal,
            expenseAmountCents: toCents(input.amount),
            payingAccountId: input.accountId,
            transactions: s.transactions,
            accounts: s.accounts,
            countInBudget: input.countInBudget,
        });

        const payTransfers: Transaction[] = [];
        const linkedPayIds: string[] = [];
        if (isCardPayNow && payingAcc && built.fundedCents > 0) {
            const byOrigin = new Map<string, number>();
            let releasedSum = 0;
            for (const rel of built.goalMeta.accountReleases) {
                const c = Math.max(0, Math.round(rel.cents));
                if (!rel.accountId || c <= 0) continue;
                byOrigin.set(rel.accountId, (byOrigin.get(rel.accountId) ?? 0) + c);
                releasedSum += c;
            }
            const manualRemainder = Math.max(0, built.fundedCents - releasedSum);
            if (manualRemainder > 0) {
                const fallbackId = s.accounts.find((a) => a.type === 'bank' || a.type === 'cash')?.id;
                if (fallbackId) {
                    byOrigin.set(fallbackId, (byOrigin.get(fallbackId) ?? 0) + manualRemainder);
                }
            }
            let idx = 0;
            for (const [originId, cents] of byOrigin.entries()) {
                const payOriginAcc = s.accounts.find((a) => a.id === originId);
                if (!payOriginAcc || cents <= 0) continue;
                const payId =
                    input.linkedCardPaymentTxIds?.[idx] ??
                    (idx === 0 ? input.linkedCardPaymentTxId : undefined) ??
                    generateSecureId();
                idx += 1;
                const payTx: Transaction = {
                    id: payId,
                    type: 'transfer',
                    category: 'Pago de tarjeta',
                    concept: `Pago ${payingAcc.name} (${goal.name})`,
                    amount: fromCents(cents),
                    date: input.date,
                    accountId: payOriginAcc.id,
                    transferToAccountId: payingAcc.id,
                    paymentMethod: resolveTransferPaymentMethod(payOriginAcc, payingAcc),
                };
                validateAndThrow('transaction', payTx);
                payTransfers.push(payTx);
                linkedPayIds.push(payId);
            }
        }

        const linkedCardPaymentTxId = linkedPayIds[0];
        if (linkedPayIds.length > 0) {
            built.goalMeta = {
                ...built.goalMeta,
                linkedCardPaymentTxId,
                linkedCardPaymentTxIds: linkedPayIds,
            };
        }

        const method = input.paymentMethod ?? resolvePaymentMethodForAccount(payingAcc);
        const expenseTx: Transaction = {
            id: txId,
            type: 'expense',
            category: input.category,
            concept: input.concept.trim() || goal.name,
            amount: input.amount,
            date: input.date,
            note: input.note?.trim() || undefined,
            icon: input.icon ?? goal.icon,
            paymentMethod: method,
            accountId: input.accountId,
            receipt: input.receipt,
            installments: input.installments,
            goalMeta: built.goalMeta,
        };
        validateAndThrow('transaction', expenseTx);

        const nextTxs: Transaction[] = [...payTransfers, expenseTx, ...s.transactions];

        const nowIso = input.date || new Date().toISOString();
        let nextGoals = s.goals.map((x) =>
            x.id === goal.id
                ? {
                    ...x,
                    achievedAt: x.achievedAt ?? nowIso,
                    ...(input.finalizeAfter ? { finalizedAt: nowIso } : {}),
                }
                : x
        );

        const remainingAfter = built.remainingAfterCents;
        if (input.finalizeAfter && remainingAfter > 0 && input.surplusAction && input.surplusAction !== 'keep') {
            const updatedGoal = nextGoals.find((x) => x.id === goal.id)!;
            const poolAfter = analyzeGoalFundingPool(updatedGoal, nextTxs, s.accounts);
            const allocation = allocateAccountReleases(poolAfter, remainingAfter, input.surplusAccountId);
            const dispId = input.dispositionId ?? generateSecureId();

            if (input.surplusAction === 'return_to_account') {
                const disp: GoalSurplusDisposition = {
                    id: dispId,
                    date: nowIso,
                    kind: 'return_to_account',
                    amountCents: remainingAfter,
                    accountId: input.surplusAccountId ?? allocation.accountReleases[0]?.accountId,
                    accountReleases: allocation.accountReleases,
                };
                nextGoals = nextGoals.map((x) =>
                    x.id === goal.id
                        ? { ...x, surplusDispositions: [...(x.surplusDispositions ?? []), disp] }
                        : x
                );
            } else if (input.surplusAction === 'transfer_to_goal' && input.surplusTargetGoalId && input.surplusTargetGoalId !== goal.id) {
                const targetContribId = input.targetContributionId ?? generateSecureId();
                const disp: GoalSurplusDisposition = {
                    id: dispId,
                    date: nowIso,
                    kind: 'transfer_to_goal',
                    amountCents: remainingAfter,
                    targetGoalId: input.surplusTargetGoalId,
                    targetContributionId: targetContribId,
                    accountReleases: allocation.accountReleases,
                };
                const transferAmount = fromCents(remainingAfter);
                const newContrib: GoalContribution = {
                    id: targetContribId,
                    date: nowIso,
                    amount: transferAmount,
                    sourceGoalId: goal.id,
                    accountId: allocation.accountReleases[0]?.accountId,
                    alreadyDeductedCents: allocation.deductedReleasedCents,
                };
                nextGoals = nextGoals.map((x) => {
                    if (x.id === goal.id) {
                        return { ...x, surplusDispositions: [...(x.surplusDispositions ?? []), disp] };
                    }
                    if (x.id === input.surplusTargetGoalId) {
                        const targetSaved = x.saved + transferAmount;
                        return {
                            ...x,
                            saved: targetSaved,
                            achievedAt: x.achievedAt ?? (targetSaved >= x.target ? nowIso : undefined),
                            contributions: [...(x.contributions ?? []), newContrib],
                        };
                    }
                    return x;
                });
            }
        }

        set({
            goals: nextGoals,
            transactions: nextTxs,
            changeLog: [
                logEntry('transaction', txId, 'create', `Gastó ${input.amount} de la meta "${goal.name}"`),
                ...s.changeLog,
            ].slice(0, 500),
        });

        return {
            txId,
            ...(linkedCardPaymentTxId ? { linkedCardPaymentTxId } : {}),
            ...(linkedPayIds.length > 0 ? { linkedCardPaymentTxIds: linkedPayIds } : {}),
        };
    },

    finalizeGoal: (input) => {
        const s = get();
        const goal = s.goals.find((x) => x.id === input.goalId);
        if (!goal) return;
        const when = input.date ?? new Date().toISOString();
        const pool = analyzeGoalFundingPool(goal, s.transactions, s.accounts);
        const surplusCents = pool.availableInGoalCents;

        let nextGoals = s.goals.map((x) =>
            x.id === goal.id
                ? { ...x, achievedAt: x.achievedAt ?? when, finalizedAt: when }
                : x
        );

        if (surplusCents > 0 && input.surplusAction !== 'none') {
            const allocation = allocateAccountReleases(pool, surplusCents, input.surplusAccountId);
            const dispId = input.dispositionId ?? generateSecureId();

            if (input.surplusAction === 'return_to_account') {
                const disp: GoalSurplusDisposition = {
                    id: dispId,
                    date: when,
                    kind: 'return_to_account',
                    amountCents: surplusCents,
                    accountId: input.surplusAccountId ?? allocation.accountReleases[0]?.accountId,
                    accountReleases: allocation.accountReleases,
                };
                nextGoals = nextGoals.map((x) =>
                    x.id === goal.id
                        ? { ...x, surplusDispositions: [...(x.surplusDispositions ?? []), disp] }
                        : x
                );
            } else if (input.surplusAction === 'transfer_to_goal' && input.surplusTargetGoalId && input.surplusTargetGoalId !== goal.id) {
                const targetContribId = input.targetContributionId ?? generateSecureId();
                const transferAmount = fromCents(surplusCents);
                const disp: GoalSurplusDisposition = {
                    id: dispId,
                    date: when,
                    kind: 'transfer_to_goal',
                    amountCents: surplusCents,
                    targetGoalId: input.surplusTargetGoalId,
                    targetContributionId: targetContribId,
                    accountReleases: allocation.accountReleases,
                };
                const newContrib: GoalContribution = {
                    id: targetContribId,
                    date: when,
                    amount: transferAmount,
                    sourceGoalId: goal.id,
                    accountId: allocation.accountReleases[0]?.accountId,
                    alreadyDeductedCents: allocation.deductedReleasedCents,
                };
                nextGoals = nextGoals.map((x) => {
                    if (x.id === goal.id) {
                        return { ...x, surplusDispositions: [...(x.surplusDispositions ?? []), disp] };
                    }
                    if (x.id === input.surplusTargetGoalId) {
                        const targetSaved = x.saved + transferAmount;
                        return {
                            ...x,
                            saved: targetSaved,
                            achievedAt: x.achievedAt ?? (targetSaved >= x.target ? when : undefined),
                            contributions: [...(x.contributions ?? []), newContrib],
                        };
                    }
                    return x;
                });
            }
        }

        set({
            goals: nextGoals,
            changeLog: [
                logEntry('goal', goal.id, 'update', `Finalizó meta "${goal.name}"`),
                ...s.changeLog,
            ].slice(0, 500),
        });
    },

    reopenGoal: (goalId) => {
        const s = get();
        const goal = s.goals.find((x) => x.id === goalId);
        if (!goal) return;
        set({
            goals: s.goals.map((x) => (x.id === goalId ? { ...x, finalizedAt: undefined } : x)),
            changeLog: [
                logEntry('goal', goalId, 'update', `Reabrió meta "${goal.name}"`),
                ...s.changeLog,
            ].slice(0, 500),
        });
    },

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
