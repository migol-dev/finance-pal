import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { useFinanceData } from "@/hooks/useFinanceData";
import { resolveTransferPaymentMethod, validateTransferAccounts } from "@/lib/payment-method-rules";
import { generateSecureId } from "@/lib/sanitizers";
import {
  computeBalances,
  computeCreditCardStatement,
  computeInvestmentProjection,
  parseDateLocal,
  type Account,
  type CreditCardStatement,
  type Debt,
  type Goal,
  type InvestmentMeta,
  type InvestmentProjection,
  type Transaction,
} from "@/lib/finance";

export type AccountGroupFilter = "all" | "liquidity" | "credit" | "investment";

export interface PayCreditCardInput {
  cardAccountId: string; fromAccountId: string; amount: number; date: string; note?: string;
}

export interface CreditYieldInput {
  accountId: string; amount: number; date: string;
}

export interface AccountWithMetrics {
  account: Account; balance: number; sharePct: number;
  recentTransactions: Transaction[];
  creditStatement?: CreditCardStatement;
  investmentProjection?: InvestmentProjection;
}

export interface CuentasTotals {
  items: AccountWithMetrics[];
  availableLiquidity: number; totalLiquidity: number;
  totalCash: number; totalBank: number; totalOther: number;
  cashPct: number; bankPct: number; hasCashAccount: boolean;
  totalInvestments: number; estimatedMonthlyYield: number;
  totalCreditDueNow: number; totalCreditUsed: number; totalCreditLimit: number;
  investmentCount: number; creditCardCount: number;
}

export interface CuentasState extends CuentasTotals {
  accounts: Account[]; transactions: Transaction[]; debts: Debt[];
  groupFilter: AccountGroupFilter;
  setGroupFilter: (group: AccountGroupFilter) => void;
  filteredItems: AccountWithMetrics[];
  selectedId: string | null; selectedItem: AccountWithMetrics | null;
  isMobileDrawerOpen: boolean; isFormOpen: boolean;
  defaultFormType: Account["type"];
  editingAccount: Account | null; deletingAccount: Account | null;
  setSelectedId: (id: string | null) => void;
  setIsMobileDrawerOpen: (open: boolean) => void;
  setIsFormOpen: (open: boolean) => void;
  setDeletingAccount: (account: Account | null) => void;
  handleSelectAccount: (id: string) => void;
  handleOpenNew: (type?: Account["type"]) => void;
  handleOpenEdit: (account: Account) => void;
  handleSaveAccount: (data: Omit<Account, "id">) => Promise<void> | void;
  handleConfirmDelete: () => Promise<void> | void;
  handlePayCreditCard: (input: PayCreditCardInput) => Promise<boolean>;
  handleSettleInstallmentEarly: (txId: string) => Promise<boolean>;
  handleCreditYield: (input: CreditYieldInput) => Promise<boolean>;
}

const GROUP_FILTERS: AccountGroupFilter[] = ["all", "liquidity", "credit", "investment"];
const DEFAULT_INVESTMENT_META: InvestmentMeta = { annualRatePct: 0, liquidity: "instant", compounding: "daily" };

function roundPct(value: number): number {
  return Math.round(value * 10) / 10;
}

function nowDate(): Date {
  return new Date(Date.now());
}

export function todayYMD(date: Date = nowDate()): string {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

export function matchesGroup(account: Account, group: AccountGroupFilter): boolean {
  if (group === "all") return true;
  if (group === "liquidity") {
    return account.type === "cash" || account.type === "bank" || account.type === "other";
  }
  if (group === "credit") return account.type === "credit_card";
  return account.type === "investment";
}

function recentForAccount(transactions: Transaction[], accountId: string): Transaction[] {
  return transactions
    .filter((tx) => tx.accountId === accountId || tx.transferToAccountId === accountId)
    .sort((a, b) => parseDateLocal(b.date).getTime() - parseDateLocal(a.date).getTime())
    .slice(0, 5);
}

function buildItems(accounts: Account[], balances: Record<string, number>, transactions: Transaction[], debts: Debt[], now: Date): AccountWithMetrics[] {
  const positiveTotal = accounts.reduce((sum, acc) => {
    const bal = balances[acc.id] ?? acc.initialBalance ?? 0;
    return bal > 0 ? sum + bal : sum;
  }, 0);

  return accounts.map((account) => {
    const balance = balances[account.id] ?? account.initialBalance ?? 0;
    const sharePct = positiveTotal > 0 && balance > 0 ? roundPct((balance / positiveTotal) * 100) : 0;
    const item: AccountWithMetrics = {
      account,
      balance,
      sharePct,
      recentTransactions: recentForAccount(transactions, account.id),
    };
    if (account.type === "credit_card" && account.creditCard) {
      item.creditStatement = computeCreditCardStatement(account, transactions, debts, now);
    }
    if (account.type === "investment") {
      item.investmentProjection = computeInvestmentProjection(
        balance,
        account.investment ?? DEFAULT_INVESTMENT_META,
        now,
      );
    }
    return item;
  });
}

interface LiquidityTotals {
  totalCash: number;
  totalBank: number;
  totalOther: number;
  hasCashAccount: boolean;
}

function liquidityTotals(items: AccountWithMetrics[]): LiquidityTotals {
  const totals: LiquidityTotals = { totalCash: 0, totalBank: 0, totalOther: 0, hasCashAccount: false };
  for (const { account, balance } of items) {
    if (account.type === "cash") {
      totals.hasCashAccount = true;
      totals.totalCash += balance;
    } else if (account.type === "bank") {
      totals.totalBank += balance;
    } else if (account.type === "other") {
      totals.totalOther += balance;
    }
  }
  return totals;
}

interface WealthTotals {
  totalInvestments: number;
  estimatedMonthlyYield: number;
  totalCreditDueNow: number;
  totalCreditUsed: number;
  totalCreditLimit: number;
  investmentCount: number;
  creditCardCount: number;
}

function wealthTotals(items: AccountWithMetrics[]): WealthTotals {
  const totals: WealthTotals = {
    totalInvestments: 0, estimatedMonthlyYield: 0, totalCreditDueNow: 0, totalCreditUsed: 0, totalCreditLimit: 0,
    investmentCount: 0, creditCardCount: 0,
  };
  for (const item of items) {
    if (item.account.type === "investment") {
      totals.investmentCount += 1;
      totals.totalInvestments += item.balance;
      totals.estimatedMonthlyYield += item.investmentProjection?.monthlyYield ?? 0;
    } else if (item.account.type === "credit_card") {
      totals.creditCardCount += 1;
      totals.totalCreditDueNow += item.creditStatement?.paymentToAvoidInterest ?? 0;
      totals.totalCreditUsed += item.creditStatement?.totalUsed ?? 0;
      totals.totalCreditLimit += item.creditStatement?.creditLimit ?? 0;
    }
  }
  return totals;
}

function summarize(items: AccountWithMetrics[]): CuentasTotals {
  const liquidity = liquidityTotals(items);
  const wealth = wealthTotals(items);
  const availableLiquidity = liquidity.totalCash + liquidity.totalBank + liquidity.totalOther;
  const cashPct = availableLiquidity > 0 ? roundPct((liquidity.totalCash / availableLiquidity) * 100) : 0;
  const bankPct = availableLiquidity > 0 ? roundPct(((liquidity.totalBank + liquidity.totalOther) / availableLiquidity) * 100) : 0;
  return { items, availableLiquidity, totalLiquidity: availableLiquidity, ...liquidity, cashPct, bankPct, ...wealth };
}

function useCuentasTotals(accounts: Account[], transactions: Transaction[], debts: Debt[], goals: Goal[]): CuentasTotals {
  return useMemo(() => {
    const endOfTime = new Date(2099, 11, 31, 23, 59, 59);
    const balances = computeBalances(accounts, transactions, debts, endOfTime, goals);
    return summarize(buildItems(accounts, balances, transactions, debts, nowDate()));
  }, [accounts, transactions, debts, goals]);
}

function parseGroupFilter(raw: string | null): AccountGroupFilter {
  return raw && (GROUP_FILTERS as string[]).includes(raw) ? (raw as AccountGroupFilter) : "all";
}

function useCuentasGroupFilter() {
  const [searchParams, setSearchParams] = useSearchParams();
  const groupFilter = parseGroupFilter(searchParams.get("grupo"));
  const setGroupFilter = useCallback(
    (group: AccountGroupFilter) => {
      setSearchParams((prev) => {
        const next = new URLSearchParams(prev);
        next.set("grupo", group);
        return next;
      }, { replace: true });
    },
    [setSearchParams],
  );
  return { groupFilter, setGroupFilter };
}

function useCuentasSelection(items: AccountWithMetrics[]) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [isMobileDrawerOpen, setIsMobileDrawerOpen] = useState(false);

  useEffect(() => {
    if (items.length === 0) {
      if (selectedId !== null) setSelectedId(null);
      return;
    }
    if (!selectedId || !items.some((item) => item.account.id === selectedId)) {
      setSelectedId(items[0].account.id);
    }
  }, [items, selectedId]);

  const selectedItem = useMemo(
    () => items.find((item) => item.account.id === selectedId) ?? null,
    [items, selectedId],
  );

  const handleSelectAccount = useCallback((id: string) => {
    setSelectedId(id);
    if (typeof window !== "undefined" && window.innerWidth < 1024) {
      setIsMobileDrawerOpen(true);
    }
  }, []);

  return { selectedId, setSelectedId, selectedItem, isMobileDrawerOpen, setIsMobileDrawerOpen, handleSelectAccount };
}

function useCuentasForm() {
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [defaultFormType, setDefaultFormType] = useState<Account["type"]>("bank");
  const [editingAccount, setEditingAccount] = useState<Account | null>(null);
  const [deletingAccount, setDeletingAccount] = useState<Account | null>(null);

  const handleOpenNew = useCallback((type: Account["type"] = "bank") => {
    setEditingAccount(null);
    setDefaultFormType(type);
    setIsFormOpen(true);
  }, []);

  const handleOpenEdit = useCallback((account: Account) => {
    setEditingAccount(account);
    setDefaultFormType(account.type);
    setIsFormOpen(true);
  }, []);

  const closeForm = useCallback(() => {
    setIsFormOpen(false);
    setEditingAccount(null);
  }, []);

  return { isFormOpen, setIsFormOpen, defaultFormType, editingAccount, deletingAccount, setDeletingAccount, handleOpenNew, handleOpenEdit, closeForm };
}

function useCuentasCrud(form: ReturnType<typeof useCuentasForm>, finance: ReturnType<typeof useFinanceData>) {
  const { addAccount, updateAccount, removeAccount } = finance;
  const { editingAccount, deletingAccount, closeForm, setDeletingAccount } = form;


  const handleSaveAccount = useCallback(
    async (data: Omit<Account, "id">) => {
      try {
        if (editingAccount) {
          await updateAccount(editingAccount.id, data);
          toast.success("Cuenta actualizada");
        } else {
          await addAccount(data);
          toast.success("Cuenta creada");
        }
        closeForm();
      } catch {
        toast.error("No se pudo guardar la cuenta");
      }
    },
    [addAccount, updateAccount, editingAccount, closeForm],
  );

  const handleConfirmDelete = useCallback(async () => {
    if (!deletingAccount) return;
    try {
      await removeAccount(deletingAccount.id);
      toast.success("Cuenta eliminada");
    } catch {
      toast.error("No se pudo eliminar la cuenta");
    }
    setDeletingAccount(null);
  }, [removeAccount, deletingAccount, setDeletingAccount]);

  return { handleSaveAccount, handleConfirmDelete };
}

function positiveAmount(raw: number): number | null {
  const amount = Math.abs(Number(raw));
  return Number.isFinite(amount) && amount > 0 ? amount : null;
}

function usePayCreditCardAction(accounts: Account[], finance: ReturnType<typeof useFinanceData>) {
  const { addTransaction } = finance;
  return useCallback(
    async (input: PayCreditCardInput): Promise<boolean> => {
      const card = accounts.find((a) => a.id === input.cardAccountId);
      const from = accounts.find((a) => a.id === input.fromAccountId);
      const amount = positiveAmount(input.amount);
      if (!card || !from || amount === null) {
        toast.error("Selecciona una cuenta y un monto válidos");
        return false;
      }
      const validation = validateTransferAccounts(accounts, from.id, card.id);
      if (!validation.valid) {
        toast.error(validation.error);
        return false;
      }
      if (typeof addTransaction !== "function") {
        toast.error("No se pudo registrar el pago");
        return false;
      }
      try {
        await addTransaction({
          type: "transfer", category: "Pago de tarjeta", concept: `Pago ${card.name}`,
          amount, date: input.date, note: input.note?.trim() || undefined,
          accountId: from.id, transferToAccountId: card.id,
          paymentMethod: resolveTransferPaymentMethod(from, card),
        });
        toast.success("Pago de tarjeta registrado");
        return true;
      } catch {
        toast.error("No se pudo registrar el pago");
        return false;
      }
    },
    [accounts, addTransaction],
  );
}

function useSettleInstallmentAction(transactions: Transaction[], finance: ReturnType<typeof useFinanceData>) {
  const { updateTx } = finance;
  return useCallback(
    async (txId: string): Promise<boolean> => {
      const tx = transactions.find((t) => t.id === txId);
      if (!tx?.installments || typeof updateTx !== "function") {
        toast.error("No se pudo liquidar la compra");
        return false;
      }
      try {
        await updateTx(txId, { installments: { ...tx.installments, settledEarlyAt: todayYMD() } });
        toast.success("Compra liquidada antes de tiempo");
        return true;
      } catch {
        toast.error("No se pudo liquidar la compra");
        return false;
      }
    },
    [transactions, updateTx],
  );
}

function useCreditYieldAction(accounts: Account[], finance: ReturnType<typeof useFinanceData>) {
  const { addTransaction, updateAccount, removeTx } = finance;
  return useCallback(async (input: CreditYieldInput): Promise<boolean> => {
    const account = accounts.find((a) => a.id === input.accountId);
    const amount = positiveAmount(input.amount);
    if (!account || amount === null || typeof addTransaction !== "function" || typeof updateAccount !== "function") {
      toast.error(!account || amount === null ? "Selecciona una inversión y un monto válidos" : "No se pudo abonar el rendimiento");
      return false;
    }
    const txId = generateSecureId();
    const stampedAt = /^\d{4}-\d{2}-\d{2}$/.test(input.date) ? `${input.date}T12:00:00.000Z` : (Number.isNaN(parseDateLocal(input.date).getTime()) ? nowDate().toISOString() : parseDateLocal(input.date).toISOString());
    try {
      await addTransaction({ id: txId, type: "income", category: "Rendimientos", concept: `Rendimientos ${account.name}`, amount, date: input.date, accountId: account.id, paymentMethod: "transfer", isYield: true });
    } catch {
      toast.error("No se pudo abonar el rendimiento");
      return false;
    }
    try {
      await updateAccount(account.id, { investment: { ...(account.investment ?? DEFAULT_INVESTMENT_META), lastYieldCreditedAt: stampedAt } });
      toast.success("Rendimiento abonado");
      return true;
    } catch {
      if (typeof removeTx === "function") await Promise.resolve(removeTx(txId)).catch(() => {});
      toast.error("No se pudo abonar el rendimiento");
      return false;
    }
  }, [accounts, addTransaction, updateAccount, removeTx]);
}

export function useCuentasState(): CuentasState {
  const finance = useFinanceData();
  const accounts = useMemo(() => finance.accounts ?? [], [finance.accounts]);
  const transactions = useMemo(() => finance.transactions ?? [], [finance.transactions]);
  const debts = useMemo(() => finance.debts ?? [], [finance.debts]);
  const goals = useMemo(() => finance.goals ?? [], [finance.goals]);
  const totals = useCuentasTotals(accounts, transactions, debts, goals);
  const { groupFilter, setGroupFilter } = useCuentasGroupFilter();
  const filteredItems = useMemo(() => totals.items.filter((item) => matchesGroup(item.account, groupFilter)), [totals.items, groupFilter]);
  const selection = useCuentasSelection(filteredItems);
  const form = useCuentasForm();
  const crud = useCuentasCrud(form, finance);
  const handlePayCreditCard = usePayCreditCardAction(accounts, finance);
  const handleSettleInstallmentEarly = useSettleInstallmentAction(transactions, finance);
  const handleCreditYield = useCreditYieldAction(accounts, finance);

  return {
    accounts, transactions, debts, ...totals, groupFilter, setGroupFilter, filteredItems, ...selection,
    isFormOpen: form.isFormOpen, setIsFormOpen: form.setIsFormOpen, defaultFormType: form.defaultFormType,
    editingAccount: form.editingAccount, deletingAccount: form.deletingAccount, setDeletingAccount: form.setDeletingAccount,
    handleOpenNew: form.handleOpenNew, handleOpenEdit: form.handleOpenEdit,
    handleSaveAccount: crud.handleSaveAccount, handleConfirmDelete: crud.handleConfirmDelete,
    handlePayCreditCard, handleSettleInstallmentEarly, handleCreditYield,
  };
}
