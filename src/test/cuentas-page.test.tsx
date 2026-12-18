import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { toast } from "sonner";
import Cuentas from "@/pages/Cuentas";
import { fmt } from "@/lib/finance";
import type { Account, Debt, Transaction } from "@/lib/finance";

const mockAddAccount = vi.fn();
const mockUpdateAccount = vi.fn();
const mockRemoveAccount = vi.fn();

let mockAccounts: Account[] = [];
let mockTransactions: Transaction[] = [];
let mockDebts: Debt[] = [];

vi.mock("@/hooks/useFinanceData", () => ({
  useFinanceData: () => ({
    accounts: mockAccounts,
    transactions: mockTransactions,
    debts: mockDebts,
    addAccount: mockAddAccount,
    updateAccount: mockUpdateAccount,
    removeAccount: mockRemoveAccount,
  }),
}));

vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

class MockResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}
global.ResizeObserver = MockResizeObserver as unknown as typeof ResizeObserver;

const CASH_ACCOUNT: Account = {
  id: "cash-1",
  name: "Dinero Físico",
  type: "cash",
  initialBalance: 1350,
  currency: "MXN",
  denominations: [
    { value: 500, count: 2, kind: "bill" },
    { value: 100, count: 3, kind: "bill" },
    { value: 10, count: 5, kind: "coin" },
  ],
};

const BANK_ACCOUNT: Account = {
  id: "bank-1",
  name: "Santander Junior",
  type: "bank",
  initialBalance: 4050,
  currency: "MXN",
  bank: "Santander",
  holderName: "Ana Pérez",
  clabe: "014180001234567890",
};

const BANK_TRANSACTIONS: Transaction[] = [1, 2, 3, 4, 5, 6].map((day) => ({
  id: `tx-${day}`,
  type: day % 2 === 0 ? "income" : "expense",
  category: "Varios",
  concept: `Movimiento ${day}`,
  amount: 50,
  date: `2026-05-0${day}`,
  accountId: "bank-1",
}));

function renderCuentas() {
  return render(
    <MemoryRouter>
      <Cuentas />
    </MemoryRouter>,
  );
}

describe("CuentasPage — Master-Detail, arqueo de efectivo y CRUD", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockAccounts = [CASH_ACCOUNT, BANK_ACCOUNT];
    mockTransactions = BANK_TRANSACTIONS;
    mockDebts = [];
    mockAddAccount.mockResolvedValue(undefined);
    mockUpdateAccount.mockResolvedValue(undefined);
    mockRemoveAccount.mockResolvedValue(undefined);
    Object.defineProperty(window, "innerWidth", {
      writable: true,
      configurable: true,
      value: 1024,
    });
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: vi.fn().mockResolvedValue(undefined) },
    });
  });

  it("muestra el resumen de liquidez, saldos completos y selección accesible", () => {
    renderCuentas();

    expect(
      screen.getByRole("heading", { level: 1, name: "Cuentas" }),
    ).toBeInTheDocument();

    const summary = screen.getByRole("region", { name: "Resumen de cuentas" });
    expect(within(summary).getByText("Disponible para usar")).toBeInTheDocument();
    expect(within(summary).getByText(fmt(5400))).toBeInTheDocument();
    expect(
      within(summary).getByText(`Efectivo ${fmt(1350)} · Débito ${fmt(4050)}`),
    ).toBeInTheDocument();
    expect(within(summary).getByText("En inversiones")).toBeInTheDocument();
    expect(within(summary).getByText("Sin inversiones aún")).toBeInTheDocument();
    expect(within(summary).getByText("Por pagar en tarjetas")).toBeInTheDocument();
    expect(within(summary).getByText("Sin tarjetas")).toBeInTheDocument();

    const cashBalance = screen.getByTestId("account-balance-cash-1");
    const bankBalance = screen.getByTestId("account-balance-bank-1");
    expect(cashBalance).toHaveTextContent("$1,350");
    expect(bankBalance).toHaveTextContent("$4,050");
    expect(cashBalance.className).toContain("font-mono-tabular");

    const selectedRow = screen.getByRole("button", {
      name: "Seleccionar cuenta Dinero Físico",
    });
    expect(selectedRow).toHaveAttribute("aria-pressed", "true");

    const statsToggle = screen.getByRole("button", {
      name: /Distribución de saldos por cuenta/i,
    });
    expect(statsToggle).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(statsToggle);
    expect(statsToggle).toHaveAttribute("aria-expanded", "true");
    expect(
      screen.getByRole("img", { name: "Distribución de dinero por cuenta" }),
    ).toBeInTheDocument();
  });

  it("permite guardar el arqueo de efectivo y valida discrepancias con el saldo", async () => {
    renderCuentas();

    const inspector = screen.getByRole("region", {
      name: "Detalle de la cuenta Dinero Físico",
    });
    expect(within(inspector).getByText("Arqueo de efectivo en vivo")).toBeInTheDocument();

    const valueInput = within(inspector).getByLabelText("Valor de denominación 1");
    const countInput = within(inspector).getByLabelText("Cantidad de denominación 1");
    expect(valueInput).toHaveValue(500);
    expect(countInput).toHaveValue(2);

    const saveBtn = within(inspector).getByRole("button", { name: "Guardar arqueo" });
    fireEvent.click(saveBtn);
    await waitFor(() =>
      expect(mockUpdateAccount).toHaveBeenCalledWith("cash-1", {
        denominations: CASH_ACCOUNT.denominations,
      }),
    );

    fireEvent.change(countInput, { target: { value: "3" } });
    expect(within(inspector).getByRole("alert")).toBeInTheDocument();
    fireEvent.click(saveBtn);
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        "El total del desglose no coincide con el saldo disponible.",
      ),
    );
    expect(mockUpdateAccount).toHaveBeenCalledTimes(1);
  });

  it("despliega la distribución de efectivo por denominación", () => {
    renderCuentas();

    const chartBtn = screen.getByRole("button", {
      name: /Mostrar distribución en gráfico/i,
    });
    expect(chartBtn).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(chartBtn);
    expect(chartBtn).toHaveAttribute("aria-expanded", "true");
    expect(
      screen.getByRole("img", { name: "Distribución de efectivo por denominación" }),
    ).toBeInTheDocument();
  });

  it("selecciona una cuenta bancaria, copia CLABE y muestra solo los últimos 5 movimientos", async () => {
    renderCuentas();

    fireEvent.click(
      screen.getByRole("button", { name: "Seleccionar cuenta Santander Junior" }),
    );

    const inspector = screen.getByRole("region", {
      name: "Detalle de la cuenta Santander Junior",
    });
    expect(within(inspector).getByText("014180001234567890")).toBeInTheDocument();
    expect(within(inspector).getByText("Santander")).toBeInTheDocument();
    expect(within(inspector).getByText("Ana Pérez")).toBeInTheDocument();

    const copyBtn = within(inspector).getByRole("button", {
      name: "Copiar CLABE de Santander Junior",
    });
    fireEvent.click(copyBtn);
    await waitFor(() =>
      expect(navigator.clipboard.writeText).toHaveBeenCalledWith("014180001234567890"),
    );
    expect(await within(inspector).findByText("Copiada")).toBeInTheDocument();

    expect(within(inspector).getByText("5 de 5")).toBeInTheDocument();
    expect(within(inspector).getByText("Movimiento 6")).toBeInTheDocument();
    expect(within(inspector).queryByText("Movimiento 1")).not.toBeInTheDocument();

    fireEvent.click(
      within(inspector).getByRole("button", { name: "Editar cuenta Santander Junior" }),
    );
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText("Editar cuenta")).toBeInTheDocument();
    expect(within(dialog).getByLabelText("Nombre de la cuenta")).toHaveValue(
      "Santander Junior",
    );
  });

  it("valida CLABE en el formulario y crea la cuenta cuando es válida", async () => {
    renderCuentas();

    fireEvent.click(screen.getByRole("button", { name: /Nueva cuenta/i }));
    const dialog = await screen.findByRole("dialog");

    fireEvent.change(within(dialog).getByLabelText("Nombre de la cuenta"), {
      target: { value: "BBVA Nómina" },
    });
    fireEvent.change(
      within(dialog).getByLabelText("CLABE interbancaria (opcional)"),
      { target: { value: "12345" } },
    );
    fireEvent.click(within(dialog).getByRole("button", { name: "Guardar cuenta" }));

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        "CLABE inválida. Debe contener 18 dígitos.",
      ),
    );
    expect(mockAddAccount).not.toHaveBeenCalled();

    fireEvent.change(
      within(dialog).getByLabelText("CLABE interbancaria (opcional)"),
      { target: { value: "012180001234567890" } },
    );
    fireEvent.click(within(dialog).getByRole("button", { name: "Guardar cuenta" }));

    await waitFor(() =>
      expect(mockAddAccount).toHaveBeenCalledWith(
        expect.objectContaining({
          name: "BBVA Nómina",
          type: "bank",
          clabe: "012180001234567890",
        }),
      ),
    );
  });

  it("permite crear una cuenta de efectivo cuando no existe una", async () => {
    mockAccounts = [BANK_ACCOUNT];
    renderCuentas();

    fireEvent.click(
      screen.getByRole("button", { name: "Crear cuenta de efectivo" }),
    );
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByLabelText("Nombre de la cuenta")).toHaveValue("Efectivo");
    expect(
      within(dialog).getByText("Desglose de efectivo (opcional)"),
    ).toBeInTheDocument();

    fireEvent.click(within(dialog).getByRole("button", { name: "Guardar cuenta" }));
    await waitFor(() =>
      expect(mockAddAccount).toHaveBeenCalledWith(
        expect.objectContaining({ name: "Efectivo", type: "cash" }),
      ),
    );
  });

  it("elimina una cuenta tras confirmar y abre el cajón móvil al seleccionar en pantalla pequeña", async () => {
    renderCuentas();

    fireEvent.click(
      screen.getByRole("button", { name: "Seleccionar cuenta Santander Junior" }),
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Eliminar cuenta Santander Junior" }),
    );
    const confirmDialog = await screen.findByRole("dialog");
    expect(within(confirmDialog).getByText("¿Eliminar cuenta?")).toBeInTheDocument();
    fireEvent.click(within(confirmDialog).getByRole("button", { name: "Sí, eliminar" }));
    await waitFor(() => expect(mockRemoveAccount).toHaveBeenCalledWith("bank-1"));

    Object.defineProperty(window, "innerWidth", {
      writable: true,
      configurable: true,
      value: 500,
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Seleccionar cuenta Dinero Físico" }),
    );
    expect(
      await screen.findByRole("heading", { name: "Detalle de la cuenta" }),
    ).toBeInTheDocument();
  });

  it("muestra traspasos entrantes en los últimos movimientos de la cuenta destino", () => {
    mockTransactions = [
      ...BANK_TRANSACTIONS,
      {
        id: "tx-transfer-in",
        type: "transfer",
        category: "Traspaso",
        concept: "Retiro a efectivo",
        amount: 500,
        date: "2026-05-07",
        accountId: "bank-1",
        transferToAccountId: "cash-1",
      },
    ];
    renderCuentas();

    const cashInspector = screen.getByRole("region", {
      name: "Detalle de la cuenta Dinero Físico",
    });
    expect(within(cashInspector).getByText("Retiro a efectivo")).toBeInTheDocument();
    expect(within(cashInspector).getByText(/\+⇄/)).toBeInTheDocument();
  });
});
