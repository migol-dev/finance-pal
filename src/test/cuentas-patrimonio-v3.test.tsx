import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { toast } from "sonner";
import Cuentas from "@/pages/Cuentas";
import {
  computeInvestmentProjection,
  fmt,
  fmt2,
  type Account,
  type Debt,
  type InvestmentMeta,
  type Transaction,
} from "@/lib/finance";

const mockAddAccount = vi.fn();
const mockUpdateAccount = vi.fn();
const mockRemoveAccount = vi.fn();
const mockAddTransaction = vi.fn();
const mockUpdateTx = vi.fn();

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
    addTransaction: mockAddTransaction,
    updateTx: mockUpdateTx,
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
window.HTMLElement.prototype.scrollIntoView = vi.fn();
if (!HTMLElement.prototype.hasPointerCapture) {
  HTMLElement.prototype.setPointerCapture = vi.fn();
  HTMLElement.prototype.releasePointerCapture = vi.fn();
  HTMLElement.prototype.hasPointerCapture = vi.fn(() => false);
}

const BANK: Account = {
  id: "bank-1",
  name: "Cuenta Nómina",
  type: "bank",
  initialBalance: 4050,
  currency: "MXN",
  bank: "BBVA",
  clabe: "012180001234567890",
};

const CASH: Account = {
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

const CARD: Account = {
  id: "card-1",
  name: "Visa Oro",
  type: "credit_card",
  initialBalance: 0,
  currency: "MXN",
  creditCard: { creditLimit: 30000, cutDay: 20, dueDay: 10 },
};

const INVESTMENT_META: InvestmentMeta = {
  annualRatePct: 12,
  liquidity: "instant",
  compounding: "daily",
};

const INVESTMENT: Account = {
  id: "inv-1",
  name: "Cajita Nu",
  type: "investment",
  initialBalance: 10000,
  currency: "MXN",
  investment: INVESTMENT_META,
};

const CARD_EXPENSE: Transaction = {
  id: "tx-super",
  type: "expense",
  category: "Alimentos",
  concept: "Súper",
  amount: 3000,
  date: "2026-04-10",
  accountId: "card-1",
};

const MSI_TX: Transaction = {
  id: "tx-msi",
  type: "expense",
  category: "Tecnología",
  concept: "Laptop",
  amount: 12000,
  date: "2026-01-10",
  accountId: "card-1",
  installments: {
    months: 12,
    totalAmount: 12000,
    firstBillingMonth: "2026-01",
  },
};

function LocationProbe() {
  const location = useLocation();
  return <output data-testid="location-search">{location.search}</output>;
}

function renderCuentas(initialEntry = "/cuentas") {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <Cuentas />
      <LocationProbe />
    </MemoryRouter>,
  );
}

describe("Centro Patrimonial /cuentas — crédito, MSI e inversiones", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockAccounts = [BANK, CARD];
    mockTransactions = [CARD_EXPENSE];
    mockDebts = [];
    mockAddAccount.mockResolvedValue(undefined);
    mockUpdateAccount.mockResolvedValue(undefined);
    mockRemoveAccount.mockResolvedValue(undefined);
    mockAddTransaction.mockResolvedValue(undefined);
    mockUpdateTx.mockResolvedValue(undefined);
    Object.defineProperty(window, "innerWidth", {
      writable: true,
      configurable: true,
      value: 1024,
    });
  });

  it("aplica ?grupo= y sincroniza los botones de filtro con la URL", async () => {
    mockAccounts = [CASH, BANK, CARD, INVESTMENT];
    renderCuentas("/cuentas?grupo=credit");

    const filters = screen.getByRole("group", { name: "Filtrar cuentas por grupo" });
    expect(within(filters).getByRole("button", { name: "Tarjetas" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(within(filters).getByRole("button", { name: "Todas" })).toHaveAttribute(
      "aria-pressed",
      "false",
    );

    const list = screen.getByRole("region", { name: "Lista de cuentas" });
    expect(
      within(list).getByRole("button", { name: "Seleccionar cuenta Visa Oro" }),
    ).toBeInTheDocument();
    expect(
      within(list).queryByRole("button", { name: "Seleccionar cuenta Cuenta Nómina" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("region", { name: "Detalle de la cuenta Visa Oro" }),
    ).toBeInTheDocument();

    const summary = screen.getByRole("region", { name: "Resumen de cuentas" });
    const projection = computeInvestmentProjection(
      10000,
      INVESTMENT_META,
      new Date(Date.now()),
    );
    expect(within(summary).getByText("Disponible para usar")).toBeInTheDocument();
    expect(within(summary).getByText(fmt(5400))).toBeInTheDocument();
    expect(
      within(summary).getByText(`Efectivo ${fmt(1350)} · Débito ${fmt(4050)}`),
    ).toBeInTheDocument();
    expect(within(summary).getByText("En inversiones")).toBeInTheDocument();
    expect(within(summary).getByText(fmt(10000))).toBeInTheDocument();
    expect(
      within(summary).getByText(`+${fmt2(projection.monthlyYield)}/mes estimados`),
    ).toBeInTheDocument();
    expect(within(summary).getByText("Por pagar en tarjetas")).toBeInTheDocument();
    expect(within(summary).getByText(fmt(3000))).toBeInTheDocument();
    expect(within(summary).getByText("Uso total 10.0%")).toBeInTheDocument();

    fireEvent.click(within(filters).getByRole("button", { name: "Inversiones" }));
    await waitFor(() =>
      expect(screen.getByTestId("location-search")).toHaveTextContent("?grupo=investment"),
    );
    expect(within(filters).getByRole("button", { name: "Inversiones" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(
      await screen.findByRole("button", { name: "Seleccionar cuenta Cajita Nu" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("region", { name: "Detalle de la cuenta Cajita Nu" }),
    ).toBeInTheDocument();
  });

  it("muestra estado vacío al filtrar un grupo sin cuentas y permite ver todas", async () => {
    mockAccounts = [BANK];
    renderCuentas("/cuentas?grupo=credit");

    const list = screen.getByRole("region", { name: "Lista de cuentas" });
    expect(within(list).getByText("No hay cuentas en este grupo")).toBeInTheDocument();
    fireEvent.click(within(list).getByRole("button", { name: "Ver todas las cuentas" }));

    await waitFor(() =>
      expect(screen.getByTestId("location-search")).toHaveTextContent("?grupo=all"),
    );
    expect(
      await within(list).findByRole("button", { name: "Seleccionar cuenta Cuenta Nómina" }),
    ).toBeInTheDocument();
  });

  it("muestra pago para no generar intereses, cuenta regresiva y uso saludable", () => {
    renderCuentas("/cuentas?grupo=credit");

    const inspector = screen.getByRole("region", {
      name: "Detalle de la cuenta Visa Oro",
    });
    expect(
      within(inspector).getByText("Pago para no generar intereses"),
    ).toBeInTheDocument();
    expect(within(inspector).getAllByText(fmt(3000)).length).toBeGreaterThan(0);
    expect(within(inspector).getByText("Límite: 10/05/2026")).toBeInTheDocument();
    expect(within(inspector).getByText("Vence en 3 días")).toBeInTheDocument();
    expect(within(inspector).getByText("Uso saludable")).toBeInTheDocument();
    expect(within(inspector).getByText("10.0%")).toBeInTheDocument();
    expect(
      within(inspector).getByText("Crédito disponible: $27,000 de $30,000"),
    ).toBeInTheDocument();
    const bar = within(inspector).getByRole("progressbar", {
      name: "Uso de la tarjeta de crédito",
    });
    expect(bar).toHaveAttribute("aria-valuenow", "10");
    expect(bar).toHaveAttribute("aria-valuetext", "Uso saludable 10.0%");
    expect(
      within(inspector).getByRole("button", { name: "Pagar tarjeta" }),
    ).toBeEnabled();
  });

  it("abre el pago de tarjeta prefijado y registra un traspaso desde la cuenta principal", async () => {
    renderCuentas("/cuentas?grupo=credit");
    const inspector = screen.getByRole("region", {
      name: "Detalle de la cuenta Visa Oro",
    });
    fireEvent.click(within(inspector).getByRole("button", { name: "Pagar tarjeta" }));

    const dialog = await screen.findByRole("dialog");
    expect(
      within(dialog).getByRole("heading", { name: "Pagar tarjeta de crédito" }),
    ).toBeInTheDocument();
    expect(within(dialog).getByLabelText("Monto a pagar")).toHaveValue(3000);
    expect(within(dialog).getByLabelText("Fecha del pago")).toHaveValue("2026-05-07");
    expect(
      within(dialog).getByRole("combobox", { name: "¿Desde qué cuenta pagas?" }),
    ).toBeInTheDocument();

    fireEvent.change(within(dialog).getByLabelText("Nota (opcional)"), {
      target: { value: "Pago quincenal" },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Confirmar pago" }));

    await waitFor(() =>
      expect(mockAddTransaction).toHaveBeenCalledWith({
        type: "transfer",
        category: "Pago de tarjeta",
        concept: "Pago Visa Oro",
        amount: 3000,
        date: "2026-05-07",
        note: "Pago quincenal",
        accountId: "bank-1",
        transferToAccountId: "card-1",
        paymentMethod: "transfer",
      }),
    );
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
    expect(toast.success).toHaveBeenCalledWith("Pago de tarjeta registrado");
  });

  it("lista compras a MSI activas, muestra uso moderado y liquida antes de tiempo", async () => {
    mockTransactions = [CARD_EXPENSE, MSI_TX];
    renderCuentas("/cuentas?grupo=credit");

    const inspector = screen.getByRole("region", {
      name: "Detalle de la cuenta Visa Oro",
    });
    expect(within(inspector).getByText("Uso moderado")).toBeInTheDocument();
    expect(within(inspector).getByText("50.0%")).toBeInTheDocument();
    expect(within(inspector).getByText("Compras a MSI activas")).toBeInTheDocument();
    expect(within(inspector).getAllByText("Laptop").length).toBeGreaterThan(0);
    expect(
      within(inspector).getByText("4 de 12 pagos · $1,000/mes · Restan $8,000"),
    ).toBeInTheDocument();

    fireEvent.click(within(inspector).getByRole("button", { name: "Liquidar antes" }));
    const dialog = await screen.findByRole("dialog");
    expect(
      within(dialog).getByText("¿Liquidar esta compra antes de tiempo?"),
    ).toBeInTheDocument();
    expect(within(dialog).getByText("Laptop")).toBeInTheDocument();
    expect(within(dialog).getByText("$8,000")).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: "Sí, liquidar" }));

    await waitFor(() =>
      expect(mockUpdateTx).toHaveBeenCalledWith("tx-msi", {
        installments: {
          months: 12,
          totalAmount: 12000,
          firstBillingMonth: "2026-01",
          settledEarlyAt: "2026-05-07",
        },
      }),
    );
    expect(toast.success).toHaveBeenCalledWith("Compra liquidada antes de tiempo");
  });

  it("muestra la proyección de inversión y abona un rendimiento editable al centavo", async () => {
    mockAccounts = [BANK, INVESTMENT];
    mockTransactions = [];
    renderCuentas("/cuentas?grupo=investment");

    const inspector = screen.getByRole("region", {
      name: "Detalle de la cuenta Cajita Nu",
    });
    const projection = computeInvestmentProjection(
      10000,
      INVESTMENT_META,
      new Date(Date.now()),
    );
    expect(within(inspector).getByText("Ganancia estimada")).toBeInTheDocument();
    expect(
      within(inspector).getByText(`+${fmt2(projection.dailyYield)} / día`),
    ).toBeInTheDocument();
    expect(
      within(inspector).getByText(`+${fmt2(projection.monthlyYield)} / mes`),
    ).toBeInTheDocument();
    expect(
      within(inspector).getByText(`+${fmt2(projection.annualYield)} / año`),
    ).toBeInTheDocument();
    expect(within(inspector).getByText("Disponible 24/7")).toBeInTheDocument();

    const toggle = within(inspector).getByRole("button", {
      name: "Abonar rendimiento sugerido",
    });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");

    const input = within(inspector).getByLabelText("Monto del rendimiento");
    expect(input).toHaveValue(Number(projection.suggestedYieldToCredit.toFixed(2)));
    fireEvent.change(input, { target: { value: "25.50" } });
    fireEvent.click(within(inspector).getByRole("button", { name: "Confirmar abono" }));

    await waitFor(() =>
      expect(mockAddTransaction).toHaveBeenCalledWith({
        id: expect.any(String),
        type: "income",
        category: "Rendimientos",
        concept: "Rendimientos Cajita Nu",
        amount: 25.5,
        date: "2026-05-07",
        accountId: "inv-1",
        paymentMethod: "transfer",
        isYield: true,
      }),
    );
    expect(mockUpdateAccount).toHaveBeenCalledWith("inv-1", {
      investment: {
        annualRatePct: 12,
        liquidity: "instant",
        compounding: "daily",
        lastYieldCreditedAt: "2026-05-07T12:00:00.000Z",
      },
    });
    await waitFor(() =>
      expect(within(inspector).queryByLabelText("Monto del rendimiento")).not.toBeInTheDocument(),
    );
    expect(toast.success).toHaveBeenCalledWith("Rendimiento abonado");
  });

  it("muestra los días restantes para una inversión a plazo fijo", () => {
    const termMeta: InvestmentMeta = {
      annualRatePct: 9.5,
      liquidity: "term",
      compounding: "at_maturity",
      maturityDate: "2026-06-01",
    };
    mockAccounts = [
      {
        id: "inv-term",
        name: "CETES 28",
        type: "investment",
        initialBalance: 50000,
        currency: "MXN",
        investment: termMeta,
      },
    ];
    mockTransactions = [];
    renderCuentas("/cuentas?grupo=investment");

    const inspector = screen.getByRole("region", {
      name: "Detalle de la cuenta CETES 28",
    });
    const projection = computeInvestmentProjection(50000, termMeta, new Date(Date.now()));
    expect(projection.daysUntilMaturity).toBe(25);
    expect(within(inspector).getByText("Vence en 25 días")).toBeInTheDocument();
  });

  it("valida y guarda una tarjeta de crédito desde el formulario guiado", async () => {
    mockAccounts = [BANK];
    mockTransactions = [];
    renderCuentas("/cuentas");
    fireEvent.click(screen.getByRole("button", { name: /Nueva cuenta/i }));
    const dialog = await screen.findByRole("dialog");

    fireEvent.click(within(dialog).getByRole("combobox", { name: "Tipo de cuenta" }));
    fireEvent.click(await screen.findByRole("option", { name: "Tarjeta de crédito" }));

    expect(within(dialog).getByLabelText("Límite de crédito")).toBeInTheDocument();
    expect(within(dialog).getByLabelText("Día de corte (1–31)")).toBeInTheDocument();
    expect(within(dialog).getByLabelText("Día límite de pago (1–31)")).toBeInTheDocument();
    expect(
      within(dialog).getByLabelText("Deuda actual previa (opcional)"),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByLabelText("Últimos 4 dígitos (opcional)"),
    ).toBeInTheDocument();
    expect(
      within(dialog).queryByLabelText("Saldo inicial"),
    ).not.toBeInTheDocument();
    expect(
      within(dialog).getByText("El monto máximo que tu banco te autorizó."),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText("Solo los últimos 4 números. Nunca el número completo."),
    ).toBeInTheDocument();

    fireEvent.change(within(dialog).getByLabelText("Nombre de la cuenta"), {
      target: { value: "Visa Platino" },
    });
    fireEvent.change(within(dialog).getByLabelText("Límite de crédito"), {
      target: { value: "30000" },
    });
    fireEvent.change(within(dialog).getByLabelText("Día de corte (1–31)"), {
      target: { value: "20" },
    });
    fireEvent.change(within(dialog).getByLabelText("Día límite de pago (1–31)"), {
      target: { value: "10" },
    });
    fireEvent.change(within(dialog).getByLabelText("Deuda actual previa (opcional)"), {
      target: { value: "5000" },
    });
    fireEvent.change(within(dialog).getByLabelText("Últimos 4 dígitos (opcional)"), {
      target: { value: "12345" },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Guardar cuenta" }));
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        "Últimos 4 dígitos: ingresa exactamente 4 números.",
      ),
    );
    expect(mockAddAccount).not.toHaveBeenCalled();

    fireEvent.change(within(dialog).getByLabelText("Últimos 4 dígitos (opcional)"), {
      target: { value: "4821" },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Guardar cuenta" }));
    await waitFor(() =>
      expect(mockAddAccount).toHaveBeenCalledWith(
        expect.objectContaining({
          name: "Visa Platino",
          type: "credit_card",
          initialBalance: -5000,
          creditCard: {
            creditLimit: 30000,
            cutDay: 20,
            dueDay: 10,
            last4: "4821",
          },
        }),
      ),
    );
  });

  it("valida y guarda una inversión a plazo fijo desde el formulario guiado", async () => {
    mockAccounts = [BANK];
    mockTransactions = [];
    renderCuentas("/cuentas");
    fireEvent.click(screen.getByRole("button", { name: /Nueva cuenta/i }));
    const dialog = await screen.findByRole("dialog");

    fireEvent.click(within(dialog).getByRole("combobox", { name: "Tipo de cuenta" }));
    fireEvent.click(
      await screen.findByRole("option", { name: "Ahorro / Inversión (Cajita / CETES)" }),
    );

    expect(within(dialog).getByLabelText("Saldo actual")).toBeInTheDocument();
    expect(within(dialog).getByLabelText("Tasa anual (%)")).toBeInTheDocument();
    expect(within(dialog).getByLabelText("Disponibilidad")).toBeInTheDocument();
    expect(within(dialog).getByLabelText("Capitalización")).toBeInTheDocument();
    expect(
      within(dialog).queryByLabelText("Fecha de vencimiento"),
    ).not.toBeInTheDocument();

    fireEvent.change(within(dialog).getByLabelText("Nombre de la cuenta"), {
      target: { value: "CETES 2027" },
    });
    fireEvent.change(within(dialog).getByLabelText("Saldo actual"), {
      target: { value: "25000" },
    });
    fireEvent.change(within(dialog).getByLabelText("Tasa anual (%)"), {
      target: { value: "150" },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Guardar cuenta" }));
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("La tasa anual debe estar entre 0 y 100."),
    );
    expect(mockAddAccount).not.toHaveBeenCalled();

    fireEvent.change(within(dialog).getByLabelText("Tasa anual (%)"), {
      target: { value: "11.5" },
    });
    fireEvent.click(within(dialog).getByRole("combobox", { name: "Disponibilidad" }));
    fireEvent.click(await screen.findByRole("option", { name: "Plazo fijo" }));
    const maturityInput = await within(dialog).findByLabelText("Fecha de vencimiento");
    fireEvent.change(maturityInput, { target: { value: "2027-01-15" } });

    fireEvent.click(within(dialog).getByRole("combobox", { name: "Capitalización" }));
    fireEvent.click(
      await screen.findByRole("option", { name: "Al vencimiento (ej. CETES)" }),
    );

    fireEvent.click(within(dialog).getByRole("button", { name: "Guardar cuenta" }));
    await waitFor(() =>
      expect(mockAddAccount).toHaveBeenCalledWith(
        expect.objectContaining({
          name: "CETES 2027",
          type: "investment",
          initialBalance: 25000,
          investment: {
            annualRatePct: 11.5,
            liquidity: "term",
            compounding: "at_maturity",
            maturityDate: "2027-01-15",
            lastYieldCreditedAt: expect.any(String),
          },
        }),
      ),
    );
    expect(screen.queryByText("-$0")).not.toBeInTheDocument();
  });

  it("allows advance payment when statement cut is covered but totalUsed > 0", () => {
    const card: Account = {
      id: "card-advance",
      name: "BBVA Oro",
      type: "credit_card",
      initialBalance: 0,
      creditCard: { creditLimit: 20000, cutDay: 20, dueDay: 10 },
    };
    const msiTx: Transaction = {
      id: "tx-msi-advance",
      type: "expense",
      category: "Compras",
      concept: "Laptop",
      amount: 12000,
      date: new Date(Date.now()).toISOString().slice(0, 10),
      accountId: "card-advance",
      paymentMethod: "card",
      installments: {
        months: 12,
        totalAmount: 12000,
        firstBillingMonth: "2099-01",
      },
    };
    mockAccounts = [
      { id: "debit-1", name: "Débito", type: "bank", initialBalance: 15000 },
      card,
    ];
    mockTransactions = [msiTx];
    renderCuentas("/cuentas?grupo=credit");
    const payButton = screen.getByRole("button", { name: "Pagar tarjeta" });
    expect(payButton).toBeEnabled();
    expect(
      screen.getByText(/Corte cubierto; puedes hacer un abono anticipado/i),
    ).toBeInTheDocument();
    fireEvent.click(payButton);
    const dialog = screen.getByRole("dialog");
    expect(
      within(dialog).getByText(/Tu corte actual está cubierto/i),
    ).toBeInTheDocument();
  });
});
