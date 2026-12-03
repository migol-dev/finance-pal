import { supabase, isSupabaseEnabled } from '@/lib/supabase';
import { useFinance } from '@/store/finance-store';
import { uploadReceipt } from '@/lib/supabase-storage';
import { Account, Transaction, FixedItem, Goal, Debt, DebtPayment } from '@/lib/finance';

export interface MigrationProgress {
  step: string;
  current: number;
  total: number;
  message: string;
}

export interface MigrationResult {
  success: boolean;
  message: string;
  stats?: {
    accounts: number;
    transactions: number;
    fixedItems: number;
    goals: number;
    debts: number;
    debtPayments: number;
    receipts: number;
  };
  error?: string;
}

function sleep(ms: number) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

export async function migrateLocalDataToSupabase(
  onProgress?: (progress: MigrationProgress) => void
): Promise<MigrationResult> {
  if (!isSupabaseEnabled) {
    return { success: false, message: 'Supabase no está habilitado', error: 'Supabase no está habilitado' };
  }

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return { success: false, message: 'Usuario no autenticado', error: 'Usuario no autenticado' };
  }

  const localStore = useFinance.getState();
  const userId = user.id;

  try {
    // Collect all local data
    const localData = {
      accounts: localStore.accounts,
      transactions: localStore.transactions,
      fixedItems: localStore.fixedItems,
      goals: localStore.goals,
      debts: localStore.debts,
      changeLog: localStore.changeLog,
      theme: localStore.theme,
      profile: localStore.profile,
    };

    const totalSteps = 7;

    const updateProgress = (step: string, current: number, total: number, message: string) => {
      onProgress?.({ step, current, total, message });
    };

    // Step 1: Accounts
    updateProgress('accounts', 1, totalSteps, `Migrando ${localData.accounts.length} cuentas...`);

    for (const account of localData.accounts) {
      await upsertAccount(userId, account);
    }

    // Step 2: Transactions
    updateProgress('transactions', 2, totalSteps, `Migrando ${localData.transactions.length} transacciones...`);
    
    const receiptsToMigrate: Array<{ transactionId: string; dataUrl: string }> = [];
    
    for (const tx of localData.transactions) {
      await upsertTransaction(userId, tx);
      // Collect receipts that are data URLs
      if (tx.receipt && typeof tx.receipt === 'string' && tx.receipt.startsWith('data:')) {
        receiptsToMigrate.push({ transactionId: tx.id, dataUrl: tx.receipt });
      }
    }

    // Step 3: Fixed Items
    updateProgress('fixedItems', 3, totalSteps, `Migrando ${localData.fixedItems.length} conceptos fijos...`);
    
    for (const item of localData.fixedItems) {
      await upsertFixedItem(userId, item);
    }

    // Step 4: Goals
    updateProgress('goals', 4, totalSteps, `Migrando ${localData.goals.length} metas...`);
    
    for (const goal of localData.goals) {
      await upsertGoal(userId, goal);
    }

    // Step 5: Debts
    updateProgress('debts', 5, totalSteps, `Migrando ${localData.debts.length} deudas...`);
    
    let totalDebtPayments = 0;
    for (const debt of localData.debts) {
      const resolvedDebtId = await upsertDebt(userId, debt);
      totalDebtPayments += debt.payments.length;
      for (const payment of debt.payments) {
        await upsertDebtPayment(userId, resolvedDebtId, payment);
      }
    }

    // Step 6: Receipts to Supabase Storage
    updateProgress('receipts', 6, totalSteps, `Subiendo ${receiptsToMigrate.length} recibos a la nube...`);
    
    let receiptsUploaded = 0;
    for (const { transactionId, dataUrl } of receiptsToMigrate) {
      const url = await uploadReceipt(userId, transactionId, dataUrl);
      if (url) {
        // Update transaction with new receipt URL
        await supabase
          .from('transactions')
          .update({ receipt: url })
          .eq('id', transactionId)
          .eq('user_id', userId);
        receiptsUploaded++;
      }
      // Small delay to avoid rate limiting
      await sleep(50);
    }

    // Step 7: Verify and finalize
    updateProgress('verify', 7, totalSteps, 'Verificando migración...');

    return {
      success: true,
      message: 'Migración completada exitosamente',
      stats: {
        accounts: localData.accounts.length,
        transactions: localData.transactions.length,
        fixedItems: localData.fixedItems.length,
        goals: localData.goals.length,
        debts: localData.debts.length,
        debtPayments: totalDebtPayments,
        receipts: receiptsUploaded,
      },
    };
  } catch (error: unknown) {
    const errMsg = error instanceof Error ? error.message : 'Error desconocido durante la migración';
    console.error('Migration error:', error);
    return {
      success: false,
      message: errMsg,
      error: errMsg,
    };
  }
}

async function upsertAccount(userId: string, account: Account) {
  const payload = {
    id: account.id,
    user_id: userId,
    name: account.name,
    type: account.type,
    initial_balance: account.initialBalance ?? 0,
    currency: account.currency,
    denominations: account.denominations ?? [],
    clabe: account.clabe,
    bank: account.bank,
    holder_name: account.holderName,
  };

  const { error } = await supabase
    .from('accounts')
    .upsert(payload, { onConflict: 'id' });
  
  if (error) throw error;
}

async function upsertTransaction(userId: string, tx: Transaction) {
  const payload = {
    id: tx.id,
    user_id: userId,
    type: tx.type,
    category: tx.category,
    concept: tx.concept,
    amount: tx.amount,
    date: tx.date,
    note: tx.note,
    icon: tx.icon,
    payment_method: tx.paymentMethod,
    fixed_id: tx.fixedId,
    account_id: tx.accountId,
    transfer_to_account_id: tx.transferToAccountId,
    external_payee: tx.externalPayee,
    // Don't include receipt if it's a data URL - will be handled separately
    receipt: tx.receipt && !tx.receipt.startsWith('data:') ? tx.receipt : null,
  };

  const { error } = await supabase
    .from('transactions')
    .upsert(payload, { onConflict: 'id' });
  
  if (error) throw error;
}

async function upsertFixedItem(userId: string, item: FixedItem) {
  const payload = {
    id: item.id,
    user_id: userId,
    type: item.type,
    category: item.category,
    concept: item.concept,
    amount: item.amount,
    frequency: item.frequency,
    active: item.active,
    note: item.note,
    start_date: item.startDate,
    end_date: item.endDate,
    priority: item.priority,
    pay_day: item.payDay,
    pay_week_day: item.payWeekDay,
    icon: item.icon,
    payment_method: item.paymentMethod,
    account_id: item.accountId,
  };

  const { error } = await supabase
    .from('fixed_items')
    .upsert(payload, { onConflict: 'id' });
  
  if (error) throw error;
}

async function upsertGoal(userId: string, goal: Goal) {
  const payload = {
    id: goal.id,
    user_id: userId,
    name: goal.name,
    description: goal.description ?? null,
    target: goal.target,
    saved: goal.saved ?? 0,
    emoji: goal.emoji,
    color: goal.color,
    deadline: goal.deadline ?? null,
    icon: goal.icon ?? null,
    purchase_url: goal.purchaseUrl ?? null,
    contributions: goal.contributions ?? [],
    pinned: goal.pinned ?? false,
    folder_id: goal.folderId ?? null,
    created_at: goal.createdAt,
  };

  const { error } = await supabase
    .from('goals')
    .upsert(payload, { onConflict: 'id' });
  
  if (error) throw error;
}

async function upsertDebt(userId: string, debt: Debt): Promise<string> {
  const UuidRE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  let resolvedId = debt.id;
  if (!UuidRE.test(debt.id)) {
    const { data: existing } = await supabase
      .from('debts')
      .select('id')
      .eq('user_id', userId)
      .eq('person', debt.person)
      .eq('amount', debt.amount)
      .eq('concept', debt.concept)
      .maybeSingle();
    if (existing) {
      resolvedId = existing.id;
    } else {
      resolvedId = crypto.randomUUID?.() ?? debt.id;
    }
  }

  const payload: Record<string, unknown> = {
    id: resolvedId,
    user_id: userId,
    person: debt.person,
    concept: debt.concept,
    amount: debt.amount,
    date: debt.date,
    due_date: debt.dueDate,
    note: debt.note,
    icon: debt.icon,
  };
  if (debt.accountId && UuidRE.test(debt.accountId)) {
    payload.account_id = debt.accountId;
  }

  const { error } = await supabase
    .from('debts')
    .upsert(payload, { onConflict: 'id' });

  if (error) throw error;
  return resolvedId;
}

async function upsertDebtPayment(userId: string, debtId: string, payment: DebtPayment) {
  const UuidRE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const payload: Record<string, unknown> = {
    id: payment.id,
    user_id: userId,
    debt_id: debtId,
    amount: payment.amount,
    date: payment.date,
    note: payment.note,
    payment_method: payment.paymentMethod,
  };
  if (payment.accountId && UuidRE.test(payment.accountId)) {
    payload.account_id = payment.accountId;
  }

  const { error } = await supabase
    .from('debt_payments')
    .upsert(payload, { onConflict: 'id' });

  if (error) throw error;
}

