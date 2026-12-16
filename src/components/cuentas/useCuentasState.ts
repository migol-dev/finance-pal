import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { useFinanceData } from "@/hooks/useFinanceData";
import {
  computeBalances,
  parseDateLocal,
  type Account,
  type Debt,
  type Transaction,
} from "@/lib/finance";

export interface AccountWithMetrics {
  account: Account;
  balance: number;
  sharePct: number;
  recentTransactions: Transaction[];
}

export interface CuentasState {
  accounts: Account[];
  items: AccountWithMetrics[];
  totalLiquidity: number;
  totalCash: number;
  totalBank: number;
  cashPct: number;
  bankPct: number;
  hasCashAccount: boolean;
  selectedId: string | null;
  selectedItem: AccountWithMetrics | null;
  isMobileDrawerOpen: boolean;
  isFormOpen: boolean;
  defaultFormType: Account["type"];
  editingAccount: Account | null;
  deletingAccount: Account | null;
  setSelectedId: (id: string | null) => void;
  setIsMobileDrawerOpen: (open: boolean) => void;
  setIsFormOpen: (open: boolean) => void;
  setDeletingAccount: (account: Account | null) => void;
  handleSelectAccount: (id: string) => void;
  handleOpenNew: (type?: Account["type"]) => void;
  handleOpenEdit: (account: Account) => void;
  handleSaveAccount: (data: Omit<Account, "id">) => Promise<void> | void;
  handleConfirmDelete: () => Promise<void> | void;
}

interface CuentasTotals {
  items: AccountWithMetrics[];
  totalLiquidity: number;
  totalCash: number;
  totalBank: number;
  cashPct: number;
  bankPct: number;
  hasCashAccount: boolean;
}

function roundPct(value: number): number {
  return Math.round(value * 10) / 10;
}

function recentForAccount(transactions: Transaction[], accountId: string): Transaction[] {
  return transactions
    .filter((tx) => tx.accountId === accountId || tx.transferToAccountId === accountId)
    .sort((a, b) => parseDateLocal(b.date).getTime() - parseDateLocal(a.date).getTime())
    .slice(0, 5);
}

function buildItems(
  accounts: Account[],
  balances: Record<string, number>,
  transactions: Transaction[],
): AccountWithMetrics[] {
  const positiveTotal = accounts.reduce((sum, acc) => {
    const bal = balances[acc.id] ?? acc.initialBalance ?? 0;
    return bal > 0 ? sum + bal : sum;
  }, 0);

  return accounts.map((account) => {
    const balance = balances[account.id] ?? account.initialBalance ?? 0;
    const sharePct =
      positiveTotal > 0 && balance > 0 ? roundPct((balance / positiveTotal) * 100) : 0;
    return {
      account,
      balance,
      sharePct,
      recentTransactions: recentForAccount(transactions, account.id),
    };
  });
}

function summarize(items: AccountWithMetrics[]): CuentasTotals {
  let totalCash = 0;
  let totalBank = 0;
  let hasCashAccount = false;

  for (const item of items) {
    if (item.account.type === "cash") {
      hasCashAccount = true;
      totalCash += item.balance;
    } else {
      totalBank += item.balance;
    }
  }

  const totalLiquidity = totalCash + totalBank;
  const cashPct = totalLiquidity > 0 ? roundPct((totalCash / totalLiquidity) * 100) : 0;
  const bankPct = totalLiquidity > 0 ? roundPct((totalBank / totalLiquidity) * 100) : 0;
  return {
    items,
    totalLiquidity,
    totalCash,
    totalBank,
    cashPct,
    bankPct,
    hasCashAccount,
  };
}

function useCuentasTotals(
  accounts: Account[],
  transactions: Transaction[],
  debts: Debt[],
): CuentasTotals {
  return useMemo(() => {
    const endOfTime = new Date(2099, 11, 31, 23, 59, 59);
    const balances = computeBalances(accounts, transactions, debts, endOfTime);
    const items = buildItems(accounts, balances, transactions);
    return summarize(items);
  }, [accounts, transactions, debts]);
}

function useCuentasSelection(accounts: Account[], items: AccountWithMetrics[]) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [isMobileDrawerOpen, setIsMobileDrawerOpen] = useState(false);

  useEffect(() => {
    if (accounts.length === 0) {
      if (selectedId !== null) setSelectedId(null);
      return;
    }
    if (!selectedId || !accounts.some((acc) => acc.id === selectedId)) {
      setSelectedId(accounts[0].id);
    }
  }, [accounts, selectedId]);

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

  return {
    selectedId,
    setSelectedId,
    selectedItem,
    isMobileDrawerOpen,
    setIsMobileDrawerOpen,
    handleSelectAccount,
  };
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

  return {
    isFormOpen,
    setIsFormOpen,
    defaultFormType,
    editingAccount,
    deletingAccount,
    setDeletingAccount,
    handleOpenNew,
    handleOpenEdit,
    closeForm,
  };
}

function useCuentasActions(
  form: ReturnType<typeof useCuentasForm>,
  finance: ReturnType<typeof useFinanceData>,
) {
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

export function useCuentasState(): CuentasState {
  const finance = useFinanceData();
  const accounts = useMemo(() => finance.accounts ?? [], [finance.accounts]);
  const transactions = useMemo(() => finance.transactions ?? [], [finance.transactions]);
  const debts = useMemo(() => finance.debts ?? [], [finance.debts]);

  const totals = useCuentasTotals(accounts, transactions, debts);
  const selection = useCuentasSelection(accounts, totals.items);
  const form = useCuentasForm();
  const actions = useCuentasActions(form, finance);

  return {
    accounts,
    items: totals.items,
    totalLiquidity: totals.totalLiquidity,
    totalCash: totals.totalCash,
    totalBank: totals.totalBank,
    cashPct: totals.cashPct,
    bankPct: totals.bankPct,
    hasCashAccount: totals.hasCashAccount,
    selectedId: selection.selectedId,
    selectedItem: selection.selectedItem,
    isMobileDrawerOpen: selection.isMobileDrawerOpen,
    isFormOpen: form.isFormOpen,
    defaultFormType: form.defaultFormType,
    editingAccount: form.editingAccount,
    deletingAccount: form.deletingAccount,
    setSelectedId: selection.setSelectedId,
    setIsMobileDrawerOpen: selection.setIsMobileDrawerOpen,
    setIsFormOpen: form.setIsFormOpen,
    setDeletingAccount: form.setDeletingAccount,
    handleSelectAccount: selection.handleSelectAccount,
    handleOpenNew: form.handleOpenNew,
    handleOpenEdit: form.handleOpenEdit,
    handleSaveAccount: actions.handleSaveAccount,
    handleConfirmDelete: actions.handleConfirmDelete,
  };
}
