import {
  buildScheduledTxId,
  fromCents,
  resolveFirstBillingMonth,
  type Account,
  type FixedItem,
  type InstallmentMeta,
  type Transaction,
} from "@/lib/finance";
import { resolvePaymentMethodForAccount, resolveTransferPaymentMethod } from "@/lib/payment-method-rules";
import type { PendingWidgetAction } from "./types";

const PROCESSED_IDS_STORAGE_KEY = "fp_widget_processed_action_ids_v1";
const MAX_STORED_ACTION_IDS = 200;

export interface WidgetActionHandlers {
  accounts: Account[];
  fixedItems: FixedItem[];
  addTx: (tx: Omit<Transaction, "id"> & { id?: string }) => Promise<string>;
  contributeGoal: (id: string, amount: number, date?: string, accountId?: string) => Promise<unknown>;
  updateAccount: (id: string, patch: Partial<Account>) => Promise<unknown>;
}

export interface ReconcileResult {
  processedIds: string[];
  appliedCount: number;
  skippedCount: number;
  failedIds: string[];
}

function readProcessedIds(): Set<string> {
  try {
    const raw = localStorage.getItem(PROCESSED_IDS_STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed.filter((v): v is string => typeof v === "string")) : new Set();
  } catch {
    return new Set();
  }
}

function writeProcessedIds(ids: Set<string>): void {
  try {
    const trimmed = Array.from(ids).slice(-MAX_STORED_ACTION_IDS);
    localStorage.setItem(PROCESSED_IDS_STORAGE_KEY, JSON.stringify(trimmed));
  } catch {
    // Ignore storage quota errors in restricted webviews.
  }
}

export function clearProcessedWidgetActionIds(): void {
  try {
    localStorage.removeItem(PROCESSED_IDS_STORAGE_KEY);
  } catch {
    // Ignore storage errors.
  }
}

function buildInstallmentsMeta(
  account: Account | undefined,
  months: number | undefined,
  amount: number,
  createdAt: string,
): InstallmentMeta | undefined {
  if (!months || months < 2 || months > 60 || account?.type !== "credit_card") return undefined;
  return {
    months,
    totalAmount: amount,
    firstBillingMonth: resolveFirstBillingMonth(createdAt, account.creditCard?.cutDay),
  };
}

async function applyCreateTransaction(
  action: Extract<PendingWidgetAction, { kind: "create_transaction" }>,
  handlers: WidgetActionHandlers,
): Promise<void> {
  const { payload, createdAt } = action;
  const amount = fromCents(Math.max(0, Math.round(payload.amountCents)));
  if (amount <= 0) return;

  const fromAcc = payload.accountId ? handlers.accounts.find((a) => a.id === payload.accountId) : handlers.accounts[0];
  const toAcc = payload.transferToAccountId
    ? handlers.accounts.find((a) => a.id === payload.transferToAccountId)
    : undefined;

  const paymentMethod =
    payload.type === "transfer" && fromAcc && toAcc
      ? resolveTransferPaymentMethod(fromAcc, toAcc)
      : resolvePaymentMethodForAccount(fromAcc);

  const installments =
    payload.type === "expense"
      ? buildInstallmentsMeta(fromAcc, payload.installmentMonths, amount, createdAt)
      : undefined;

  await handlers.addTx({
    type: payload.type,
    amount,
    concept: payload.concept.trim() || "Movimiento rápido",
    category: payload.type === "transfer" ? "Traspaso" : payload.category || "Otros",
    date: createdAt,
    accountId: fromAcc?.id,
    ...(payload.type === "transfer" && toAcc ? { transferToAccountId: toAcc.id } : {}),
    paymentMethod,
    ...(installments ? { installments } : {}),
  });
}

async function applyRecordFixedItem(
  action: Extract<PendingWidgetAction, { kind: "record_fixed_item" }>,
  handlers: WidgetActionHandlers,
): Promise<void> {
  const fixed = handlers.fixedItems.find((f) => f.id === action.payload.fixedId);
  if (!fixed) return;

  const txType: Transaction["type"] =
    fixed.type === "income_fixed" ? "income" : fixed.type === "saving_fixed" ? "saving" : "expense";
  const txDate = new Date(`${action.payload.dueISO}T12:00:00`).toISOString();

  await handlers.addTx({
    id: buildScheduledTxId(fixed.id, action.payload.dueISO),
    type: txType,
    category: fixed.category || "Otros",
    concept: fixed.concept || "Concepto fijo",
    amount: fixed.amount,
    date: txDate,
    fixedId: fixed.id,
    accountId: fixed.accountId,
    paymentMethod: fixed.paymentMethod,
  });
}

async function applyCreditInvestmentYield(
  action: Extract<PendingWidgetAction, { kind: "credit_investment_yield" }>,
  handlers: WidgetActionHandlers,
): Promise<void> {
  const acc = handlers.accounts.find((a) => a.id === action.payload.accountId);
  const amount = fromCents(Math.max(0, Math.round(action.payload.amountCents)));
  if (!acc || amount <= 0) return;

  await handlers.addTx({
    type: "income",
    category: "Rendimientos",
    concept: `Rendimientos ${acc.name}`,
    amount,
    date: action.createdAt,
    accountId: acc.id,
    paymentMethod: "transfer",
    isYield: true,
  });

  if (acc.investment) {
    await handlers.updateAccount(acc.id, {
      investment: { ...acc.investment, lastYieldCreditedAt: action.createdAt },
    });
  }
}

async function dispatchAction(
  action: PendingWidgetAction,
  handlers: WidgetActionHandlers,
): Promise<void> {
  switch (action.kind) {
    case "create_transaction":
      await applyCreateTransaction(action, handlers);
      return;
    case "contribute_goal": {
      const amount = fromCents(Math.max(0, Math.round(action.payload.amountCents)));
      if (amount > 0) {
        await handlers.contributeGoal(action.payload.goalId, amount, action.createdAt, action.payload.accountId);
      }
      return;
    }
    case "record_fixed_item":
      await applyRecordFixedItem(action, handlers);
      return;
    case "credit_investment_yield":
      await applyCreditInvestmentYield(action, handlers);
      return;
  }
}

/**
 * Reconciles queued native Android widget actions idempotently against useFinanceData().
 */
export async function reconcilePendingWidgetActions(
  actions: PendingWidgetAction[],
  handlers: WidgetActionHandlers,
): Promise<ReconcileResult> {
  const processed = readProcessedIds();
  const processedIds: string[] = [];
  const failedIds: string[] = [];
  let appliedCount = 0;
  let skippedCount = 0;

  for (const action of actions) {
    if (!action.actionId) {
      skippedCount += 1;
      continue;
    }
    if (processed.has(action.actionId)) {
      processedIds.push(action.actionId);
      skippedCount += 1;
      continue;
    }
    try {
      await dispatchAction(action, handlers);
      processed.add(action.actionId);
      processedIds.push(action.actionId);
      appliedCount += 1;
    } catch {
      failedIds.push(action.actionId);
    }
  }

  writeProcessedIds(processed);
  return { processedIds, appliedCount, skippedCount, failedIds };
}
