import {
  buildScheduledTxId,
  fromCents,
  resolveFirstBillingMonth,
  type Account,
  type FixedItem,
  type InstallmentMeta,
  type Transaction,
} from "@/lib/finance";
import {
  allowedMethodsForAccount,
  resolvePaymentMethodForAccount,
  resolveTransferPaymentMethod,
  validateTransferAccounts,
} from "@/lib/payment-method-rules";
import type { PendingWidgetAction } from "./types";

const PROCESSED_IDS_STORAGE_KEY = "fp_widget_processed_action_ids_v1";
const MAX_STORED_ACTION_IDS = 200;
const YMD_RE = /^\d{4}-\d{2}-\d{2}$/;

export interface WidgetActionHandlers {
  accounts: Account[];
  fixedItems: FixedItem[];
  addTx: (tx: Omit<Transaction, "id"> & { id?: string }) => Promise<string>;
  /** Mirror a transaction that was already uploaded by native background sync without re-POSTing. */
  mirrorSyncedTx?: (tx: Transaction) => void;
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

function resolveActionDateISO(dateISO: string | undefined, fallback: string): string {
  const raw = dateISO?.trim();
  if (raw && YMD_RE.test(raw)) {
    const [y, m, d] = raw.split("-").map(Number);
    const parsed = new Date(y, m - 1, d);
    if (
      parsed.getFullYear() === y &&
      parsed.getMonth() === m - 1 &&
      parsed.getDate() === d
    ) {
      return `${raw}T12:00:00`;
    }
  }
  return fallback;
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

type CreateTransactionAction = Extract<PendingWidgetAction, { kind: "create_transaction" }>;
type CreateTransactionPayload = CreateTransactionAction["payload"];

function resolveTransactionAccounts(
  accounts: Account[],
  payload: CreateTransactionPayload,
): { fromAcc: Account | undefined; toAcc: Account | undefined } | null {
  let fromAcc = payload.accountId
    ? accounts.find((a) => a.id === payload.accountId)
    : accounts[0];
  let toAcc = payload.transferToAccountId
    ? accounts.find((a) => a.id === payload.transferToAccountId)
    : undefined;
  if (payload.type === "transfer") {
    const transferCheck = validateTransferAccounts(accounts, fromAcc?.id, toAcc?.id);
    if (!transferCheck.valid) return null;
    fromAcc = transferCheck.from;
    toAcc = transferCheck.to;
  }
  return { fromAcc, toAcc };
}

function resolveCreatePaymentMethod(
  payload: CreateTransactionPayload,
  fromAcc: Account | undefined,
  toAcc: Account | undefined,
) {
  if (payload.type === "transfer" && fromAcc && toAcc) {
    return resolveTransferPaymentMethod(fromAcc, toAcc);
  }
  if (payload.paymentMethod && allowedMethodsForAccount(fromAcc).includes(payload.paymentMethod)) {
    return payload.paymentMethod;
  }
  return resolvePaymentMethodForAccount(fromAcc);
}

function categoryForCreate(payload: CreateTransactionPayload): string {
  return payload.type === "transfer" ? "Traspaso" : payload.category || "Otros";
}

function resolveDeterministicTxId(action: CreateTransactionAction): string | undefined {
  return action.payload.txId?.trim() || action.actionId || undefined;
}

function buildCreateTxRecord(
  action: CreateTransactionAction,
  amount: number,
  fromAcc: Account | undefined,
  toAcc: Account | undefined,
): Omit<Transaction, "id"> & { id?: string } {
  const { payload, createdAt } = action;
  const paymentMethod = resolveCreatePaymentMethod(payload, fromAcc, toAcc);
  const txDate = resolveActionDateISO(payload.dateISO, createdAt);
  const installments =
    payload.type === "expense"
      ? buildInstallmentsMeta(fromAcc, payload.installmentMonths, amount, txDate)
      : undefined;
  const deterministicId = resolveDeterministicTxId(action);

  return {
    ...(deterministicId ? { id: deterministicId } : {}),
    type: payload.type,
    amount,
    concept: payload.concept.trim() || "Movimiento rápido",
    category: categoryForCreate(payload),
    date: txDate,
    accountId: fromAcc?.id,
    ...(payload.type === "transfer" && toAcc ? { transferToAccountId: toAcc.id } : {}),
    paymentMethod,
    ...(installments ? { installments } : {}),
    note: payload.note?.trim() || undefined,
  };
}

type ActionHandler<K extends PendingWidgetAction["kind"]> = (
  action: Extract<PendingWidgetAction, { kind: K }>,
  handlers: WidgetActionHandlers,
) => Promise<boolean>;

async function applyCreateTransaction(
  action: CreateTransactionAction,
  handlers: WidgetActionHandlers,
): Promise<boolean> {
  const amount = fromCents(Math.max(0, Math.round(action.payload.amountCents)));
  if (amount <= 0) return true;

  if (action.payload.type === "transfer" && handlers.accounts.length === 0) {
    return false;
  }

  const resolved = resolveTransactionAccounts(handlers.accounts, action.payload);
  if (!resolved) return true;

  const txRecord = buildCreateTxRecord(action, amount, resolved.fromAcc, resolved.toAcc);
  if (action.syncedToCloud && txRecord.id && handlers.mirrorSyncedTx) {
    handlers.mirrorSyncedTx({ ...txRecord, id: txRecord.id });
    return true;
  }

  await handlers.addTx(txRecord);
  return true;
}

async function applyContributeGoal(
  action: Extract<PendingWidgetAction, { kind: "contribute_goal" }>,
  handlers: WidgetActionHandlers,
): Promise<boolean> {
  const amount = fromCents(Math.max(0, Math.round(action.payload.amountCents)));
  if (amount <= 0) return true;

  const contributionDate = resolveActionDateISO(action.payload.dateISO, action.createdAt);
  await handlers.contributeGoal(action.payload.goalId, amount, contributionDate, action.payload.accountId);
  return true;
}

async function applyRecordFixedItem(
  action: Extract<PendingWidgetAction, { kind: "record_fixed_item" }>,
  handlers: WidgetActionHandlers,
): Promise<boolean> {
  const fixed = handlers.fixedItems.find((f) => f.id === action.payload.fixedId);
  if (!fixed) return handlers.fixedItems.length > 0;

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
  return true;
}

async function applyCreditInvestmentYield(
  action: Extract<PendingWidgetAction, { kind: "credit_investment_yield" }>,
  handlers: WidgetActionHandlers,
): Promise<boolean> {
  const acc = handlers.accounts.find((a) => a.id === action.payload.accountId);
  const amount = fromCents(Math.max(0, Math.round(action.payload.amountCents)));
  if (amount <= 0) return true;
  if (!acc) return handlers.accounts.length > 0;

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
  return true;
}

const WIDGET_ACTION_HANDLERS: { [K in PendingWidgetAction["kind"]]: ActionHandler<K> } = {
  create_transaction: applyCreateTransaction,
  contribute_goal: applyContributeGoal,
  record_fixed_item: applyRecordFixedItem,
  credit_investment_yield: applyCreditInvestmentYield,
};

async function dispatchAction(
  action: PendingWidgetAction,
  handlers: WidgetActionHandlers,
): Promise<boolean> {
  const handler = WIDGET_ACTION_HANDLERS[action.kind] as ActionHandler<PendingWidgetAction["kind"]>;
  return handler(action, handlers);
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
      const settled = await dispatchAction(action, handlers);
      if (!settled) {
        // Required entities are not hydrated yet; keep queued without ack so next pass retries.
        skippedCount += 1;
        continue;
      }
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
