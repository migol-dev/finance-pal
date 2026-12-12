import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { DeudasV2 } from "@/components/deudas/DeudasV2";
import { MetasV2 } from "@/components/metas/MetasV2";
import { MovimientosV2 } from "@/components/movimientos/MovimientosV2";
import {
  DEFAULT_APP_SETTINGS,
  type Account,
  type Debt,
  type Goal,
  type GoalFolder,
  type Transaction,
} from "@/lib/finance";

class MockResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}
global.ResizeObserver = MockResizeObserver as unknown as typeof ResizeObserver;

const mockAddTx = vi.fn();
const mockUpdateTx = vi.fn();
const mockRemoveTx = vi.fn();
const mockUpdateDebt = vi.fn();
const mockAddGoal = vi.fn();

const mockState = {
  accounts: [] as Account[],
  transactions: [] as Transaction[],
  debts: [] as Debt[],
  goals: [] as Goal[],
  goalFolders: [] as GoalFolder[],
  activeYear: 2026,
  activeMonth: 9,
  appSettings: { ...DEFAULT_APP_SETTINGS, accentColor: "emerald" as const },
  syncFiltersToURL: false,
};

vi.mock("@/hooks/useFinanceData", () => ({
  useFinanceData: () => ({
    ...mockState,
    addTx: mockAddTx,
    updateTx: mockUpdateTx,
    removeTx: mockRemoveTx,
    addDebt: vi.fn(),
    updateDebt: mockUpdateDebt,
    removeDebt: vi.fn(),
    addDebtPayment: vi.fn(),
    removeDebtPayment: vi.fn(),
    addGoal: mockAddGoal,
    updateGoal: vi.fn(),
    removeGoal: vi.fn(),
    contributeGoal: vi.fn(),
    addGoalFolder: vi.fn(),
    updateGoalFolder: vi.fn(),
    removeGoalFolder: vi.fn(),
    setSyncFiltersToURL: vi.fn(),
  }),
}));

describe("F1 Characterization — V2 Views (DeudasV2, MetasV2, MovimientosV2)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.innerWidth = 1280;

    mockState.accounts = [
      { id: "acc-1", name: "BBVA Nómina", type: "bank", initialBalance: 20000 },
      { id: "acc-2", name: "Cartera Efectivo", type: "cash", initialBalance: 2500 },
    ];
    mockState.transactions = [
      {
        id: "tx-1",
        type: "expense",
        category: "Alimentación",
        concept: "Despensa semanal",
        amount: 1250,
        date: "2026-10-16T12:00:00.000Z",
        accountId: "acc-1",
        paymentMethod: "card",
      },
    ];
    mockState.debts = [
      {
        id: "debt-1",
        person: "Carlos Mendoza",
        concept: "Préstamo para viaje",
        amount: 5000,
        date: "2026-10-10T12:00:00.000Z",
        type: "me_deben",
        payments: [],
      },
    ];
    mockState.goals = [
      {
        id: "goal-1",
        name: "Viaje a Japón",
        target: 50000,
        saved: 20000,
        emoji: "",
        color: "gradient-sunset",
        folderId: "f-root",
        createdAt: "2026-01-01T00:00:00.000Z",
        contributions: [],
      },
    ];
    mockState.goalFolders = [
      {
        id: "f-root",
        name: "Viajes",
        color: "gradient-sunset",
        order: 0,
        createdAt: "2026-01-01T00:00:00.000Z",
      },
      {
        id: "f-child",
        name: "Asia",
        parentId: "f-root",
        color: "gradient-sunset",
        order: 1,
        createdAt: "2026-01-01T00:00:00.000Z",
      },
    ];
  });

  it("DeudasV2 opens inspector and switches into debt editor form", async () => {
    render(
      <MemoryRouter>
        <DeudasV2 />
      </MemoryRouter>
    );

    const card = screen.getByText("Préstamo para viaje").closest(".group")!;
    fireEvent.click(card);
    expect(screen.getByRole("complementary", { name: "Inspector de deuda" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /editar/i }));
    await waitFor(() => {
      expect(screen.getByText("Editar deuda")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Actualizar deuda" })).toBeInTheDocument();
    });
  });

  it("MetasV2 renders nested folders, opens inspector, and opens goal edit modal", async () => {
    render(
      <MemoryRouter>
        <MetasV2 />
      </MemoryRouter>
    );

    expect(screen.getByText("Viaje a Japón")).toBeInTheDocument();
    const goalCard = screen.getByText("Viaje a Japón").closest(".group")!;
    fireEvent.click(goalCard);
    expect(screen.getByRole("complementary", { name: "Inspector de meta" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /editar/i }));
    await waitFor(() => {
      expect(screen.getByText("Editar meta")).toBeInTheDocument();
    });
  });

  it("MovimientosV2 opens row detail, toggles edit mode, and opens transfer creation form", async () => {
    render(
      <MemoryRouter>
        <MovimientosV2 />
      </MemoryRouter>
    );

    fireEvent.click(screen.getByText("Despensa semanal"));
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Editar" })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: "Editar" }));
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Guardar cambios" })).toBeInTheDocument();
    });

    const newBtn = screen.getAllByRole("button", { name: /nuevo movimiento/i })[0];
    fireEvent.click(newBtn);
    await waitFor(() => {
      expect(screen.getByText("Nuevo Movimiento")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: "Traspasos" }));
    expect(screen.getByText("Cuenta origen")).toBeInTheDocument();
    expect(screen.getByText("Cuenta destino")).toBeInTheDocument();
  });
});
