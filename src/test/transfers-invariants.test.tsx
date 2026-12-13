import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, renderHook, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { computeBalances, type Account, type Transaction, type Goal, type FixedItem, type Debt } from "@/lib/finance";
import { computeAllBudgetProgress, type Budget } from "@/lib/budgets";
import {
  resolveTransferPaymentMethod,
  validateTransferAccounts,
} from "@/lib/payment-method-rules";
import { validateAndBuildTransaction } from "@/components/movimientos/transaction-form-utils";
import { useDashboardMetrics } from "@/components/dashboard/hooks/useDashboardMetrics";
import { useAnualData } from "@/components/anual/hooks/useAnualData";
import { QuickTransactionSheet } from "@/components/app/QuickTransactionSheet";
import { useQuickTxModal } from "@/store/ui-quick-tx-store";

if (!HTMLElement.prototype.setPointerCapture) {
  HTMLElement.prototype.setPointerCapture = vi.fn();
  HTMLElement.prototype.releasePointerCapture = vi.fn();
  HTMLElement.prototype.hasPointerCapture = vi.fn(() => false);
}

const mockAddTx = vi.fn();

const mockState = {
  accounts: [
    { id: "bank-1", name: "BBVA", type: "bank", initialBalance: 10000 },
    { id: "cash-1", name: "Efectivo", type: "cash", initialBalance: 2000 },
    { id: "bank-2", name: "Nu", type: "bank", initialBalance: 5000 },
  ] as Account[],
  transactions: [] as Transaction[],
  fixedItems: [] as FixedItem[],
  goals: [] as Goal[],
  debts: [] as Debt[],
  budgets: [] as Budget[],
  activeYear: 2026,
  activeMonth: 9,
  profile: { name: "Test" },
  appSettings: { accentColor: "emerald" },
  customCategories: [],
};

vi.mock("@/hooks/useFinanceData", () => ({
  useFinanceData: () => ({
    ...mockState,
    addTransaction: mockAddTx,
    addTx: mockAddTx,
    uploadReceipt: vi.fn(),
    ensureScheduledTransactions: vi.fn(),
    setActive: vi.fn(),
  }),
}));

describe("F4.1 — Invariantes y validación de traspasos", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useQuickTxModal.getState().closeQuickTx();
    mockState.transactions = [
      {
        id: "inc-1",
        type: "income",
        concept: "Sueldo",
        amount: 8000,
        category: "Trabajo / Sueldo",
        date: "2026-10-01",
        accountId: "bank-1",
        paymentMethod: "transfer",
      },
      {
        id: "exp-1",
        type: "expense",
        concept: "Super",
        amount: 2000,
        category: "Alimentación",
        date: "2026-10-03",
        accountId: "bank-1",
        paymentMethod: "card",
      },
    ];
    mockState.budgets = [
      {
        id: "b-1",
        category: "Alimentación",
        amount: 3000,
        period: "monthly",
        alertThresholds: [80, 100],
        archived: false,
        createdAt: "2026-10-01T00:00:00Z",
        updatedAt: "2026-10-01T00:00:00Z",
      },
    ];
  });

  it("preserva patrimonio total y es 100% reversible al editar o eliminar", () => {
    const baseBalances = computeBalances(mockState.accounts, mockState.transactions);
    const totalBefore = Object.values(baseBalances).reduce((a, b) => a + b, 0);

    const transferTx: Transaction = {
      id: "tr-1",
      type: "transfer",
      concept: "Retiro a cartera",
      amount: 1500,
      category: "Traspaso",
      date: "2026-10-05",
      accountId: "bank-1",
      transferToAccountId: "cash-1",
      paymentMethod: "cash",
    };

    // Agregar traspaso
    const withTransfer = computeBalances(mockState.accounts, [...mockState.transactions, transferTx]);
    expect(withTransfer["bank-1"]).toBe(baseBalances["bank-1"] - 1500);
    expect(withTransfer["cash-1"]).toBe(baseBalances["cash-1"] + 1500);
    expect(Object.values(withTransfer).reduce((a, b) => a + b, 0)).toBe(totalBefore);

    // Editar monto y destino
    const editedTx: Transaction = { ...transferTx, amount: 2500, transferToAccountId: "bank-2" };
    const afterEdit = computeBalances(mockState.accounts, [...mockState.transactions, editedTx]);
    expect(afterEdit["cash-1"]).toBe(baseBalances["cash-1"]);
    expect(afterEdit["bank-1"]).toBe(baseBalances["bank-1"] - 2500);
    expect(afterEdit["bank-2"]).toBe(baseBalances["bank-2"] + 2500);
    expect(Object.values(afterEdit).reduce((a, b) => a + b, 0)).toBe(totalBefore);

    // Borrar traspaso restaura estado idéntico
    const afterDelete = computeBalances(mockState.accounts, mockState.transactions);
    expect(afterDelete).toEqual(baseBalances);
  });

  it("no crea llaves fantasma en cuentas inexistentes y origen===destino tiene efecto neto 0", () => {
    const txs: Transaction[] = [
      {
        id: "tr-ghost",
        type: "transfer",
        concept: "Cuenta eliminada",
        amount: 500,
        category: "Traspaso",
        date: "2026-10-05",
        accountId: "missing-origin",
        transferToAccountId: "missing-dest",
      },
      {
        id: "tr-self",
        type: "transfer",
        concept: "Mismo origen/destino",
        amount: 999,
        category: "Traspaso",
        date: "2026-10-05",
        accountId: "bank-1",
        transferToAccountId: "bank-1",
      },
    ];
    const balances = computeBalances(mockState.accounts, txs);
    expect(balances["missing-origin"]).toBeUndefined();
    expect(balances["missing-dest"]).toBeUndefined();
    expect(balances["bank-1"]).toBe(10000);
  });

  it("no altera Ingresos, Gastos, Ahorros, Neto, Tasa ni Presupuestos", () => {
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <MemoryRouter>{children}</MemoryRouter>
    );

    const { result: dashBefore } = renderHook(() => useDashboardMetrics(), { wrapper });
    const { result: anualBefore } = renderHook(() => useAnualData(), { wrapper });
    const budgetsBefore = computeAllBudgetProgress(
      mockState.budgets,
      mockState.transactions,
      { year: 2026, month: 9, accountIds: mockState.accounts.map((a) => a.id) },
    );

    mockState.transactions.push({
      id: "tr-2",
      type: "transfer",
      concept: "Traspaso Alimentos",
      amount: 4000,
      category: "Alimentación",
      date: "2026-10-10",
      accountId: "bank-1",
      transferToAccountId: "bank-2",
      paymentMethod: "transfer",
    });

    const { result: dashAfter } = renderHook(() => useDashboardMetrics(), { wrapper });
    const { result: anualAfter } = renderHook(() => useAnualData(), { wrapper });
    const budgetsAfter = computeAllBudgetProgress(
      mockState.budgets,
      mockState.transactions,
      { year: 2026, month: 9, accountIds: mockState.accounts.map((a) => a.id) },
    );

    expect(dashAfter.current.monthStats).toEqual(dashBefore.current.monthStats);
    expect(anualAfter.current.totals).toEqual(anualBefore.current.totals);
    expect(anualAfter.current.savingsRate).toBe(anualBefore.current.savingsRate);
    expect(budgetsAfter[0].spent).toBe(budgetsBefore[0].spent);
  });

  it("valida origen != destino, cuentas existentes y método efectivo vs transferencia", () => {
    const bank = mockState.accounts[0];
    const cash = mockState.accounts[1];
    const bank2 = mockState.accounts[2];

    expect(resolveTransferPaymentMethod(bank, cash)).toBe("cash");
    expect(resolveTransferPaymentMethod(cash, bank)).toBe("cash");
    expect(resolveTransferPaymentMethod(bank, bank2)).toBe("transfer");

    expect(validateTransferAccounts(mockState.accounts, "bank-1", "bank-1").valid).toBe(false);
    expect(validateTransferAccounts(mockState.accounts, "missing", "bank-2").valid).toBe(false);
    expect(validateTransferAccounts(mockState.accounts, "bank-1", "missing").valid).toBe(false);
    expect(validateTransferAccounts(mockState.accounts, "bank-1", "cash-1").valid).toBe(true);

    const built = validateAndBuildTransaction({
      type: "transfer",
      concept: "Fondeo efectivo",
      amount: "500",
      category: "Traspaso",
      date: "2026-10-12",
      accountId: "bank-1",
      transferToAccountId: "cash-1",
      paymentMethod: "card",
      note: "",
      accounts: mockState.accounts,
    });
    expect(built?.paymentMethod).toBe("cash");
    expect(built?.transferToAccountId).toBe("cash-1");

    const invalid = validateAndBuildTransaction({
      type: "transfer",
      concept: "Inválido",
      amount: "500",
      category: "Traspaso",
      date: "2026-10-12",
      accountId: "bank-1",
      transferToAccountId: "bank-1",
      paymentMethod: "transfer",
      note: "",
      accounts: mockState.accounts,
    });
    expect(invalid).toBeNull();
  });

  it("permite crear un traspaso explícito desde QuickTransactionSheet", async () => {
    render(<QuickTransactionSheet />);
    useQuickTxModal.getState().openQuickTx("expense");

    const transferBtn = await screen.findByRole("button", { name: /Traspaso/i });
    fireEvent.click(transferBtn);

    expect(screen.getByTestId("quick-transfer-fields")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/Monto/i), { target: { value: "600" } });
    fireEvent.change(screen.getByLabelText(/Concepto/i), { target: { value: "Retiro cajero" } });

    fireEvent.click(screen.getByRole("button", { name: /Guardar Traspaso/i }));

    await waitFor(() => {
      expect(mockAddTx).toHaveBeenCalledTimes(1);
    });
    const payload = mockAddTx.mock.calls[0][0];
    expect(payload.type).toBe("transfer");
    expect(payload.accountId).toBe("bank-1");
    expect(payload.transferToAccountId).toBe("cash-1");
    expect(payload.paymentMethod).toBe("cash");
  });
});
