import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import type { Budget, Transaction } from "@/lib/finance";
import { PresupuestosPage } from "@/components/presupuestos/PresupuestosPage";

const mockAddBudget = vi.fn();
const mockUpdateBudget = vi.fn();
const mockRemoveBudget = vi.fn();
const mockArchiveBudget = vi.fn();

let mockBudgets: Budget[] = [];
let mockTransactions: Transaction[] = [];

vi.mock("@/hooks/useFinanceData", () => ({
  useFinanceData: () => ({
    budgets: mockBudgets,
    transactions: mockTransactions,
    accounts: [{ id: "acc-1", name: "Banco", type: "bank", initialBalance: 5000 }],
    customCategories: [],
    activeYear: 2026,
    activeMonth: 4,
    setActive: vi.fn(),
    resetToToday: vi.fn(),
    addBudget: mockAddBudget,
    updateBudget: mockUpdateBudget,
    removeBudget: mockRemoveBudget,
    archiveBudget: mockArchiveBudget,
  }),
}));

describe("F3.5 — Presupuestos UI & Accessibility", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockBudgets = [];
    mockTransactions = [];
    mockAddBudget.mockResolvedValue({});
    mockUpdateBudget.mockResolvedValue(undefined);
    mockRemoveBudget.mockResolvedValue(undefined);
    mockArchiveBudget.mockResolvedValue(undefined);
  });

  it("muestra estado vacío accionable y permite crear un presupuesto desde el modal", async () => {
    render(
      <MemoryRouter>
        <PresupuestosPage />
      </MemoryRouter>,
    );

    expect(screen.getByText("Sin presupuestos mensuales aún")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Crear mi primer presupuesto/i }));
    const amountInput = screen.getByLabelText(/Límite mensual/i);
    fireEvent.change(amountInput, { target: { value: "3500" } });
    fireEvent.click(screen.getByRole("button", { name: /Guardar presupuesto/i }));

    await waitFor(() =>
      expect(mockAddBudget).toHaveBeenCalledWith({
        category: "Alimentación",
        amount: 3500,
        alertThresholds: [80, 100],
      }),
    );
  });

  it("renderiza progreso accesible, etiqueta de categoría huérfana y filtros de estado", async () => {
    mockBudgets = [
      {
        id: "b-ok",
        category: "Salud",
        amount: 2000,
        period: "monthly",
        alertThresholds: [80, 100],
        archived: false,
        createdAt: "2026-01-01T00:00:00Z",
        updatedAt: "2026-01-01T00:00:00Z",
      },
      {
        id: "b-warn",
        category: "Transporte",
        amount: 1000,
        period: "monthly",
        alertThresholds: [80, 100],
        archived: false,
        createdAt: "2026-01-01T00:00:00Z",
        updatedAt: "2026-01-01T00:00:00Z",
      },
      {
        id: "b-orphan",
        category: "AntiguaRenombrada",
        amount: 500,
        period: "monthly",
        alertThresholds: [80, 100],
        archived: false,
        createdAt: "2026-01-01T00:00:00Z",
        updatedAt: "2026-01-01T00:00:00Z",
      },
    ];
    mockTransactions = [
      {
        id: "t1",
        type: "expense",
        category: "Salud",
        concept: "Consulta",
        amount: 400,
        date: "2026-05-03",
      },
      {
        id: "t2",
        type: "expense",
        category: "Transporte",
        concept: "Uber",
        amount: 850,
        date: "2026-05-04",
      },
      {
        id: "t3",
        type: "expense",
        category: "AntiguaRenombrada",
        concept: "Cargo",
        amount: 600,
        date: "2026-05-05",
      },
    ];

    render(
      <MemoryRouter>
        <PresupuestosPage />
      </MemoryRouter>,
    );

    const saludBar = screen.getByRole("progressbar", { name: /Progreso mensual de Salud/i });
    expect(saludBar).toHaveAttribute("aria-valuenow", "20");
    expect(screen.getByText("Categoría sin catálogo")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("tab", { name: /En alerta/i }));
    expect(screen.getByText("Transporte")).toBeInTheDocument();
    expect(screen.queryByText("Salud")).toBeNull();

    fireEvent.click(screen.getByRole("tab", { name: /Activos/i }));
    fireEvent.click(screen.getByRole("button", { name: /Archivar presupuesto de Salud/i }));
    await waitFor(() => expect(mockArchiveBudget).toHaveBeenCalledWith("b-ok", true));

    fireEvent.click(screen.getByRole("button", { name: /Eliminar presupuesto de Transporte/i }));
    fireEvent.click(screen.getByRole("button", { name: /^Eliminar$/i }));
    await waitFor(() => expect(mockRemoveBudget).toHaveBeenCalledWith("b-warn"));
  });
});
