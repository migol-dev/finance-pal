import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { toast } from "sonner";
import Fijos from "@/pages/Fijos";
import { fmt, monthlyAmount, type Account, type FixedItem, type Transaction } from "@/lib/finance";

const mockAddFixed = vi.fn();
const mockUpdateFixed = vi.fn();
const mockRemoveFixed = vi.fn();
const mockToggleFixed = vi.fn();

let mockFixedItems: FixedItem[] = [];
let mockAccounts: Account[] = [];
let mockTransactions: Transaction[] = [];

vi.mock("@/hooks/useFinanceData", () => ({
  useFinanceData: () => ({
    fixedItems: mockFixedItems,
    accounts: mockAccounts,
    transactions: mockTransactions,
    customCategories: [],
    addCustomCategory: vi.fn(),
    addFixed: mockAddFixed,
    updateFixed: mockUpdateFixed,
    removeFixed: mockRemoveFixed,
    toggleFixed: mockToggleFixed,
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

function pad(n: number): string {
  return String(n).padStart(2, "0");
}
function localISO(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}
function todayISO(): string {
  return localISO(new Date());
}
function endOfNextYear(): string {
  const now = new Date();
  return `${now.getFullYear() + 1}-12-31`;
}

function makeFixed(overrides: Partial<FixedItem> & { id: string; concept: string }): FixedItem {
  return {
    type: "expense_fixed",
    category: "Otros",
    amount: 100,
    frequency: "monthly",
    active: true,
    startDate: todayISO(),
    endDate: endOfNextYear(),
    priority: "medium",
    ...overrides,
  };
}

function fixtures(): FixedItem[] {
  const todayDay = new Date().getDate();
  return [
    makeFixed({
      id: "f1",
      concept: "Salario mensual",
      type: "income_fixed",
      category: "Trabajo",
      note: "Nómina",
      amount: 15000,
      frequency: "monthly",
      payDay: todayDay,
    }),
    makeFixed({
      id: "f2",
      concept: "Netflix",
      type: "expense_fixed",
      category: "Entretenimiento",
      note: "Suscripción streaming",
      amount: 2000,
      frequency: "monthly",
      priority: "high",
    }),
    makeFixed({
      id: "f3",
      concept: "Súper semanal",
      type: "expense_variable",
      category: "Alimentación",
      note: "Mandado",
      amount: 500,
      frequency: "weekly",
      payWeekDay: 1,
    }),
    makeFixed({
      id: "f4",
      concept: "Ahorro automático",
      type: "saving_fixed",
      category: "Ahorro",
      note: "Meta emergencia",
      amount: 1200,
      frequency: "monthly",
    }),
    makeFixed({
      id: "f5",
      concept: "Gasto pausado",
      type: "expense_fixed",
      category: "Otros",
      amount: 9999,
      frequency: "monthly",
      active: false,
    }),
  ];
}

function renderFijos() {
  return render(
    <MemoryRouter>
      <Fijos />
    </MemoryRouter>,
  );
}

describe("FijosPage — resumen mensual, filtros y Master-Detail", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockFixedItems = fixtures();
    mockAccounts = [{ id: "bank-1", name: "Banco Principal", type: "bank", initialBalance: 1000 }];
    mockTransactions = [];
    mockAddFixed.mockResolvedValue(undefined);
    mockUpdateFixed.mockResolvedValue(undefined);
    mockRemoveFixed.mockResolvedValue(undefined);
    mockToggleFixed.mockResolvedValue(undefined);
    Object.defineProperty(window, "innerWidth", {
      writable: true,
      configurable: true,
      value: 1024,
    });
  });

  it("muestra el resumen mensual activo y el próximo vencimiento", () => {
    renderFijos();

    expect(
      screen.getByRole("heading", { level: 1, name: "Conceptos Fijos" }),
    ).toBeInTheDocument();

    const summary = screen.getByRole("region", {
      name: "Resumen mensual de conceptos fijos",
    });
    const expectedExpense = 2000 + 500 * 4.345;
    const metricValue = (hint: string) =>
      within(summary).getByText(hint).parentElement;
    expect(metricValue("Estimado mensual de ingresos fijos activos")).toHaveTextContent(
      fmt(15000),
    );
    expect(
      metricValue("Estimado mensual de gastos fijos y variables activos"),
    ).toHaveTextContent(fmt(expectedExpense));
    expect(metricValue("Estimado mensual de ahorro programado")).toHaveTextContent(
      fmt(1200),
    );
    expect(within(summary).getByText("Próximo vencimiento")).toBeInTheDocument();
    expect(within(summary).getByText("Salario mensual")).toBeInTheDocument();
    expect(within(summary).getByText(/Vence hoy/)).toBeInTheDocument();
    expect(within(summary).queryByText(fmt(9999))).not.toBeInTheDocument();
  });

  it("omite la ocurrencia de hoy ya registrada y muestra el siguiente vencimiento pendiente", () => {
    const f1 = fixtures().find((item) => item.id === "f1")!;
    mockFixedItems = [f1];
    mockTransactions = [
      {
        id: "tx-f1-today",
        type: "income",
        category: "Trabajo",
        concept: "Salario mensual",
        amount: 15000,
        date: new Date().toISOString(),
        fixedId: "f1",
      },
    ];

    renderFijos();

    const summary = screen.getByRole("region", {
      name: "Resumen mensual de conceptos fijos",
    });
    expect(within(summary).getByText("Próximo vencimiento")).toBeInTheDocument();
    expect(within(summary).getByText("Salario mensual")).toBeInTheDocument();
    expect(within(summary).queryByText(/Vence hoy/)).not.toBeInTheDocument();
    expect(within(summary).getByText(/Vence en \d+ días/)).toBeInTheDocument();
  });

  it("filtra por tipo, frecuencia y búsqueda, y permite limpiar filtros", () => {
    renderFijos();

    const list = screen.getByRole("region", { name: "Lista de conceptos fijos" });
    expect(within(list).getByText("Netflix")).toBeInTheDocument();
    expect(within(list).getByText("Súper semanal")).toBeInTheDocument();
    expect(within(list).getByText("Gasto pausado")).toBeInTheDocument();

    const typeTabs = screen.getByRole("tablist", {
      name: "Filtrar por tipo de concepto",
    });
    fireEvent.click(within(typeTabs).getByRole("tab", { name: "Ingresos" }));
    expect(within(list).getByText("Salario mensual")).toBeInTheDocument();
    expect(within(list).queryByText("Netflix")).not.toBeInTheDocument();
    expect(within(typeTabs).getByRole("tab", { name: "Ingresos" })).toHaveAttribute(
      "aria-selected",
      "true",
    );

    fireEvent.click(within(typeTabs).getByRole("tab", { name: "Todos" }));
    const freqTabs = screen.getByRole("tablist", { name: "Filtrar por frecuencia" });
    fireEvent.click(within(freqTabs).getByRole("tab", { name: "Semanal" }));
    expect(within(list).getByText("Súper semanal")).toBeInTheDocument();
    expect(within(list).queryByText("Salario mensual")).not.toBeInTheDocument();

    fireEvent.click(within(freqTabs).getByRole("tab", { name: "Todas" }));
    const search = screen.getByRole("searchbox", { name: "Buscar conceptos fijos" });
    fireEvent.change(search, { target: { value: "streaming" } });
    expect(within(list).getByText("Netflix")).toBeInTheDocument();
    expect(within(list).queryByText("Ahorro automático")).not.toBeInTheDocument();

    fireEvent.change(search, { target: { value: "sin coincidencias" } });
    expect(within(list).getByText("Sin coincidencias")).toBeInTheDocument();
    fireEvent.click(within(list).getByRole("button", { name: "Limpiar filtros" }));
    expect(search).toHaveValue("");
    expect(within(list).getByText("Salario mensual")).toBeInTheDocument();
  });

  it("selecciona un concepto y muestra equivalencia mensual y proyección anual", () => {
    renderFijos();

    const rowBtn = screen.getByRole("button", {
      name: "Seleccionar concepto Ahorro automático",
    });
    fireEvent.click(rowBtn);
    expect(rowBtn).toHaveAttribute("aria-pressed", "true");

    const inspector = screen.getByRole("region", {
      name: "Detalle del concepto Ahorro automático",
    });
    expect(within(inspector).getByText("Equivalente mensual").parentElement).toHaveTextContent(
      fmt(1200),
    );
    expect(within(inspector).getByText("Proyección anual").parentElement).toHaveTextContent(
      fmt(1200 * 12),
    );
    expect(within(inspector).getByText("Ahorro")).toBeInTheDocument();
    expect(within(inspector).getByText("Automática")).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: "Seleccionar concepto Súper semanal" }),
    );
    const weeklyInspector = screen.getByRole("region", {
      name: "Detalle del concepto Súper semanal",
    });
    const expectedMonthly = monthlyAmount(
      mockFixedItems.find((item) => item.id === "f3")!,
    );
    expect(within(weeklyInspector).getByText(fmt(expectedMonthly * 12))).toBeInTheDocument();
  });

  it("muestra el estado pausado y alterna el switch activo", async () => {
    renderFijos();

    const list = screen.getByRole("region", { name: "Lista de conceptos fijos" });
    fireEvent.click(
      within(list).getByRole("button", { name: "Seleccionar concepto Gasto pausado" }),
    );
    const inspector = screen.getByRole("region", {
      name: "Detalle del concepto Gasto pausado",
    });
    expect(within(inspector).getByText(/no se incluye en tus proyecciones/i)).toBeInTheDocument();

    const toggle = within(list).getByRole("switch", {
      name: "Alternar estado activo de Netflix",
    });
    fireEvent.click(toggle);
    await waitFor(() => expect(mockToggleFixed).toHaveBeenCalledWith("f2"));
  });

  it("valida y crea un concepto fijo desde el diálogo", async () => {
    renderFijos();

    fireEvent.click(screen.getByRole("button", { name: "Nuevo concepto" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText("Nuevo concepto fijo")).toBeInTheDocument();

    fireEvent.click(within(dialog).getByRole("button", { name: "Crear concepto fijo" }));
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("Completa concepto y monto"),
    );
    expect(mockAddFixed).not.toHaveBeenCalled();

    fireEvent.change(within(dialog).getByLabelText("Concepto"), {
      target: { value: "Renta" },
    });
    fireEvent.change(within(dialog).getByLabelText("Monto"), {
      target: { value: "8500" },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Crear concepto fijo" }));

    await waitFor(() =>
      expect(mockAddFixed).toHaveBeenCalledWith(
        expect.objectContaining({
          concept: "Renta",
          amount: 8500,
          type: "expense_fixed",
          category: "Otros",
          frequency: "monthly",
          active: true,
          paymentMethod: "transfer",
        }),
      ),
    );
  });

  it("edita un concepto existente y elimina tras confirmar", async () => {
    renderFijos();

    const list = screen.getByRole("region", { name: "Lista de conceptos fijos" });
    fireEvent.click(within(list).getByRole("button", { name: "Editar Netflix" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText("Editar concepto fijo")).toBeInTheDocument();
    expect(within(dialog).getByLabelText("Concepto")).toHaveValue("Netflix");
    expect(within(dialog).getByLabelText("Monto")).toHaveValue(2000);

    fireEvent.change(within(dialog).getByLabelText("Monto"), {
      target: { value: "349" },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Guardar cambios" }));
    await waitFor(() =>
      expect(mockUpdateFixed).toHaveBeenCalledWith(
        "f2",
        expect.objectContaining({ concept: "Netflix", amount: 349 }),
      ),
    );

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    fireEvent.click(within(list).getByRole("button", { name: "Eliminar Netflix" }));
    const confirmDialog = await screen.findByRole("dialog");
    expect(
      within(confirmDialog).getByText("¿Eliminar concepto recurrente?"),
    ).toBeInTheDocument();
    fireEvent.click(
      within(confirmDialog).getByRole("button", { name: "Sí, eliminar" }),
    );
    await waitFor(() => expect(mockRemoveFixed).toHaveBeenCalledWith("f2"));
  });
});
