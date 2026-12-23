import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, screen, fireEvent, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { DashboardV2 } from "@/components/dashboard/DashboardV2";
import type { Account, Debt, FixedItem, Goal, Transaction } from "@/lib/finance";

class MockResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}
global.ResizeObserver = MockResizeObserver as unknown as typeof ResizeObserver;

const mockEnsureScheduledTransactions = vi.fn();

interface MockDashboardState {
  accounts: Account[];
  transactions: Transaction[];
  fixedItems: FixedItem[];
  goals: Goal[];
  debts: Debt[];
  budgets: never[];
  customCategories: never[];
  activeYear: number;
  activeMonth: number;
  profile: { name: string };
  appSettings: { accentColor: string };
}

let mockState: MockDashboardState;

vi.mock("@/hooks/useFinanceData", () => ({
  useFinanceData: () => ({
    accounts: mockState.accounts,
    transactions: mockState.transactions,
    fixedItems: mockState.fixedItems,
    goals: mockState.goals,
    debts: mockState.debts,
    budgets: mockState.budgets,
    customCategories: mockState.customCategories,
    activeYear: mockState.activeYear,
    activeMonth: mockState.activeMonth,
    profile: mockState.profile,
    appSettings: mockState.appSettings,
    ensureScheduledTransactions: mockEnsureScheduledTransactions,
    setActive: vi.fn(),
  }),
}));

function createBaseState(): MockDashboardState {
  return {
    accounts: [
      {
        id: "cash-1",
        name: "Efectivo",
        type: "cash",
        initialBalance: 1500,
        denominations: [
          { value: 500, count: 2 },
          { value: 100, count: 5 },
        ],
      },
      { id: "bank-1", name: "Nómina", type: "bank", initialBalance: 10000 },
      { id: "other-1", name: "Monedero", type: "other", initialBalance: 500 },
      {
        id: "inv-1",
        name: "CETES",
        type: "investment",
        initialBalance: 20000,
        investment: { annualRatePct: 8, liquidity: "instant", compounding: "daily" },
      },
      {
        id: "card-1",
        name: "Visa Oro",
        type: "credit_card",
        initialBalance: 0,
        creditCard: { creditLimit: 50000, cutDay: 5, dueDay: 20 },
      },
    ],
    transactions: [
      {
        id: "tx-msi",
        type: "expense",
        concept: "Laptop a MSI",
        category: "Tecnología",
        amount: 12000,
        date: "2026-10-01",
        accountId: "card-1",
        installments: {
          months: 12,
          totalAmount: 12000,
          firstBillingMonth: "2026-10",
        },
      },
    ],
    fixedItems: [],
    goals: [
      {
        id: "goal-1",
        name: "Viaje",
        target: 10000,
        saved: 4000,
        emoji: "✈️",
        color: "gradient-primary",
        createdAt: "2026-01-01T00:00:00.000Z",
      },
    ],
    debts: [
      {
        id: "debt-rec",
        person: "Ana",
        concept: "Préstamo",
        amount: 2500,
        date: "2026-10-01",
        type: "me_deben",
        payments: [{ id: "pay-rec", amount: 500, date: "2026-10-05", accountId: "bank-1" }],
      },
      {
        id: "debt-owe",
        person: "Banco",
        concept: "Compra",
        amount: 1500,
        date: "2026-10-01",
        type: "yo_debo",
        payments: [{ id: "pay-owe", amount: 500, date: "2026-10-10", accountId: "bank-1" }],
      },
    ],
    budgets: [],
    customCategories: [],
    activeYear: 2026,
    activeMonth: 9, // Octubre
    profile: { name: "Valeria" },
    appSettings: { accentColor: "emerald" },
  };
}

function renderDashboard() {
  return render(
    <MemoryRouter>
      <DashboardV2 />
    </MemoryRouter>,
  );
}

function heroRegion(): HTMLElement {
  return screen.getByRole("region", { name: "Resumen de tu dinero disponible" });
}

describe("CP-05 — Claridad del Inicio: Disponible para usar, MSI e inversiones separadas", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 9, 15, 10, 0, 0));
    vi.clearAllMocks();
    sessionStorage.clear();
    mockState = createBaseState();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("muestra 'Disponible para usar' solo con cash + bank + other y excluye inversiones/metas/tarjetas", () => {
    renderDashboard();

    const hero = heroRegion();
    expect(within(hero).getByText("Disponible para usar")).toBeInTheDocument();
    expect(within(hero).getByText("Efectivo y cuentas de débito")).toBeInTheDocument();
    // $1,500 efectivo (denominaciones) + $10,500 débito/otras = $12,000 (sin $20,000 inversiones ni meta $4,000 en la cifra héroe)
    expect(within(hero).getByText("$12,000")).toBeInTheDocument();
    expect(within(hero).queryByText("$32,000")).not.toBeInTheDocument();
    const investmentsLink = within(hero).getByRole("link", { name: /En inversiones/ });
    expect(within(investmentsLink).getByText("$20,000")).toBeInTheDocument();
    const goalsLink = within(hero).getByRole("link", { name: /En metas/ });
    expect(within(goalsLink).getByText("$4,000")).toBeInTheDocument();
  });

  it("un gasto de $12,000 a 12 MSI no reduce ni vuelve negativo 'Disponible para usar'", () => {
    mockState = {
      ...createBaseState(),
      accounts: [
        { id: "bank-1", name: "Débito", type: "bank", initialBalance: 500 },
        {
          id: "card-1",
          name: "Visa Oro",
          type: "credit_card",
          initialBalance: 0,
          creditCard: { creditLimit: 30000, cutDay: 5, dueDay: 20 },
        },
      ],
      transactions: [
        {
          id: "tx-msi",
          type: "expense",
          concept: "Laptop a MSI",
          category: "Tecnología",
          amount: 12000,
          date: "2026-10-01",
          accountId: "card-1",
          installments: { months: 12, totalAmount: 12000, firstBillingMonth: "2026-10" },
        },
      ],
      goals: [],
      debts: [],
    };

    renderDashboard();
    const hero = heroRegion();
    expect(within(hero).getByText("$500")).toBeInTheDocument();
    expect(within(hero).queryByText("-$11,500")).not.toBeInTheDocument();

    const button = screen.getByRole("button", { name: "Ver resumen completo" });
    fireEvent.click(button);
    expect(within(hero).getByText("$12,000")).toBeInTheDocument();
  });

  it("muestra En inversiones, En metas y Por pagar al corte como indicadores separados con enlaces", () => {
    renderDashboard();

    const investments = screen.getByRole("link", { name: /En inversiones/ });
    expect(investments).toHaveAttribute("href", "/cuentas?grupo=investment");
    expect(within(investments).getByText("$20,000")).toBeInTheDocument();

    const goals = screen.getByRole("link", { name: /En metas/ });
    expect(goals).toHaveAttribute("href", "/metas");
    expect(within(goals).getByText("$4,000")).toBeInTheDocument();

    const credit = screen.getByRole("link", { name: /Por pagar al corte/ });
    expect(credit).toHaveAttribute("href", "/cuentas?grupo=credit");
    expect(within(credit).getByText("$1,000")).toBeInTheDocument();
    expect(within(credit).getByText("Vence 20/10/2026")).toBeInTheDocument();
  });

  it("los gastos del mes usan solo la cuota MSI 1/N (no el total de la compra)", () => {
    mockState = { ...createBaseState(), debts: [] };
    renderDashboard();
    const gastosLabel = screen.getByText("Gastos");
    const gastosCard = gastosLabel.parentElement?.parentElement;
    expect(gastosCard).not.toBeNull();
    expect(within(gastosCard as HTMLElement).getByText("$1,000")).toBeInTheDocument();
  });

  it("despliega el resumen completo solo al abrir 'Ver resumen completo'", () => {
    renderDashboard();
    const button = screen.getByRole("button", { name: "Ver resumen completo" });
    expect(button).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByText("Patrimonio neto")).not.toBeInTheDocument();
    expect(screen.queryByText("Por cobrar")).not.toBeInTheDocument();

    fireEvent.click(button);
    expect(button).toHaveAttribute("aria-expanded", "true");
    const panelId = button.getAttribute("aria-controls");
    expect(panelId).toBeTruthy();
    const panel = document.getElementById(panelId as string);
    expect(panel).not.toBeNull();

    expect(within(panel as HTMLElement).getByText("Efectivo")).toBeInTheDocument();
    expect(within(panel as HTMLElement).getByText("$1,500")).toBeInTheDocument();
    expect(within(panel as HTMLElement).getByText("Débito")).toBeInTheDocument();
    expect(within(panel as HTMLElement).getByText("$10,500")).toBeInTheDocument();
    expect(within(panel as HTMLElement).getByText("Por cobrar")).toBeInTheDocument();
    expect(within(panel as HTMLElement).getByText("$2,000")).toBeInTheDocument();
    expect(
      within(panel as HTMLElement).getByText("Deuda total tarjetas (incl. MSI)"),
    ).toBeInTheDocument();
    expect(within(panel as HTMLElement).getByText("$12,000")).toBeInTheDocument();
    expect(within(panel as HTMLElement).getByText("Patrimonio neto")).toBeInTheDocument();
    expect(within(panel as HTMLElement).getByText("$21,000")).toBeInTheDocument();

    fireEvent.click(button);
    expect(button).toHaveAttribute("aria-expanded", "false");
  });

  it("muestra 'Al corriente' cuando no hay pago pendiente y oculta el indicador si no hay tarjetas", () => {
    mockState = {
      ...createBaseState(),
      transactions: [],
      accounts: [
        { id: "bank-1", name: "Nómina", type: "bank", initialBalance: 1000 },
        {
          id: "card-1",
          name: "Visa Oro",
          type: "credit_card",
          initialBalance: 0,
          creditCard: { creditLimit: 50000, cutDay: 5, dueDay: 20 },
        },
      ],
    };
    const { unmount } = renderDashboard();
    const credit = screen.getByRole("link", { name: /Por pagar al corte/ });
    expect(within(credit).getByText("Al corriente")).toBeInTheDocument();
    unmount();

    mockState = {
      ...createBaseState(),
      transactions: [],
      accounts: [{ id: "bank-1", name: "Nómina", type: "bank", initialBalance: 1000 }],
    };
    renderDashboard();
    expect(screen.queryByRole("link", { name: /Por pagar al corte/ })).not.toBeInTheDocument();
  });

  it("incluye la tarjeta por vencer dentro de Próximos pagos con enlace a /cuentas?grupo=credit", () => {
    renderDashboard();
    const section = screen.getByRole("region", { name: "Próximos pagos" });
    expect(within(section).getByText("Próximos pagos")).toBeInTheDocument();
    expect(within(section).getByText("1 pendientes")).toBeInTheDocument();

    const cardLink = within(section).getByRole("link", { name: /Visa Oro/ });
    expect(cardLink).toHaveAttribute("href", "/cuentas?grupo=credit");
    expect(within(cardLink).getByText("$1,000")).toBeInTheDocument();
    expect(within(cardLink).getByText("en 5d")).toBeInTheDocument();
    expect(within(section).getByRole("link", { name: "Ver tarjetas" })).toHaveAttribute(
      "href",
      "/cuentas?grupo=credit",
    );
  });

  it("enmascara los montos del héroe al activar privacidad", () => {
    renderDashboard();
    fireEvent.click(screen.getByLabelText("Ocultar saldos"));
    const hero = heroRegion();
    expect(within(hero).getAllByText("••••••").length).toBeGreaterThan(0);
    fireEvent.click(screen.getByLabelText("Mostrar saldos"));
    expect(within(hero).getByText("$12,000")).toBeInTheDocument();
  });
});
