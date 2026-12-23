import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, fireEvent, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import Dashboard from "@/pages/Dashboard";
import { DashboardV2 } from "@/components/dashboard/DashboardV2";
import type { Account, Transaction, Goal, FixedItem, Debt } from "@/lib/finance";

// Mock de ResizeObserver
class MockResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}
global.ResizeObserver = MockResizeObserver as unknown as typeof ResizeObserver;

const mockEnsureScheduledTransactions = vi.fn();

let mockState = {
  accounts: [] as Account[],
  transactions: [] as Transaction[],
  fixedItems: [] as FixedItem[],
  goals: [] as Goal[],
  debts: [] as Debt[],
  activeYear: 2026,
  activeMonth: 9, // Octubre
  profile: { name: "Valeria Gómez" },
  appSettings: { accentColor: "emerald" },
};

vi.mock("@/hooks/useFinanceData", () => ({
  useFinanceData: () => ({
    accounts: mockState.accounts,
    transactions: mockState.transactions,
    fixedItems: mockState.fixedItems,
    goals: mockState.goals,
    debts: mockState.debts,
    activeYear: mockState.activeYear,
    activeMonth: mockState.activeMonth,
    profile: mockState.profile,
    appSettings: mockState.appSettings,
    ensureScheduledTransactions: mockEnsureScheduledTransactions,
    setActive: vi.fn(),
  }),
}));

describe("Sprint 3 DashboardV2 & Dual Dispatcher Suite", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    mockState = {
      accounts: [
        {
          id: "acc-1",
          name: "BBVA Nómina",
          type: "bank",
          initialBalance: 20000,
        },
        {
          id: "acc-2",
          name: "Cartera Efectivo",
          type: "cash",
          initialBalance: 2500,
        },
        {
          id: "acc-3",
          name: "Tarjeta de Crédito",
          type: "bank",
          initialBalance: -4000, // Pasivo
        },
      ],
      transactions: [
        {
          id: "tx-1",
          concept: "Nómina Quincenal",
          amount: 15000,
          type: "income",
          date: "2026-10-15",
          category: "Sueldo",
          accountId: "acc-1",
        },
        {
          id: "tx-2",
          concept: "Supermercado Semanal",
          amount: 3200,
          type: "expense",
          date: "2026-10-16",
          category: "Despensa",
          accountId: "acc-1",
        },
        {
          id: "tx-3",
          concept: "Café de Especialidad",
          amount: 120,
          type: "expense",
          date: "2026-10-18",
          category: "Restaurantes",
          accountId: "acc-2",
        },
      ],
      fixedItems: [
        {
          id: "fix-1",
          concept: "Internet Fibra Óptica",
          amount: 650,
          type: "expense_fixed",
          category: "Servicios",
          active: true,
          startDate: "2026-01-01",
          endDate: "2026-12-31",
          priority: "medium",
          frequency: "monthly",
          payDay: 28,
        },
      ],
      goals: [
        {
          id: "goal-1",
          name: "Fondo de Emergencia",
          target: 50000,
          saved: 25000,
          emoji: "🛡️",
          pinned: true,
          color: "gradient-primary",
        },
      ],
      debts: [
        {
          id: "debt-1",
          person: "Carlos Méndez",
          concept: "Préstamo personal",
          amount: 5000,
          date: "2026-10-02",
          payments: [{ id: "pay-1", amount: 2000, date: "2026-10-10" }],
        },
      ],
      activeYear: 2026,
      activeMonth: 9, // Octubre
      profile: { name: "Valeria Gómez" },
      appSettings: { accentColor: "emerald" },
    };
  });

  describe("Dashboard.tsx V2 wrapper", () => {
    it("renderiza DashboardV2", () => {
      render(
        <MemoryRouter>
          <Dashboard />
        </MemoryRouter>
      );

      // Debe contener elementos característicos de DashboardV2
      expect(screen.getByText("Disponible para usar")).toBeInTheDocument();
      expect(screen.getByText("Flujo del Mes")).toBeInTheDocument();
      expect(screen.getByText("Movimientos Recientes")).toBeInTheDocument();
      expect(screen.queryByText("v2")).not.toBeInTheDocument();
      expect(screen.getByText("Hola, Valeria")).toBeInTheDocument();
    });
  });

  describe("Cálculos Financieros y Escenario Editorial (DashboardV2)", () => {
    it("muestra saludo editorial con nombre de usuario sin badge v2 y con PageHeader", () => {
      render(
        <MemoryRouter>
          <DashboardV2 />
        </MemoryRouter>
      );

      expect(
        screen.getByRole("heading", { level: 1, name: "Hola, Valeria" })
      ).toBeInTheDocument();
      expect(screen.queryByText("v2")).not.toBeInTheDocument();
      expect(mockEnsureScheduledTransactions).toHaveBeenCalled();
    });

    it("calcula y formatea el patrimonio neto, ingresos, gastos y ahorro", () => {
      render(
        <MemoryRouter>
          <DashboardV2 />
        </MemoryRouter>
      );

      expect(screen.getByText("Disponible para usar")).toBeInTheDocument();
      expect(screen.getByText("Ingresos")).toBeInTheDocument();
      expect(screen.getByText("Gastos")).toBeInTheDocument();
      expect(screen.getByText("Ahorro")).toBeInTheDocument();

      // Debe listar las transacciones recientes
      expect(screen.getByText("Nómina Quincenal")).toBeInTheDocument();
      expect(screen.getByText("Supermercado Semanal")).toBeInTheDocument();
      expect(screen.getByText("Café de Especialidad")).toBeInTheDocument();
    });

    it("muestra Disponible para usar y el desglose progresivo con patrimonio neto exacto", () => {
      render(
        <MemoryRouter>
          <DashboardV2 />
        </MemoryRouter>
      );

      // Disponible para usar = efectivo $4,380 + débito neto $27,800 ($31,800 - $4,000 sobregiro) = $32,180
      expect(screen.getByText("Disponible para usar")).toBeInTheDocument();
      expect(screen.getByText("$32,180")).toBeInTheDocument();

      // En metas se muestra como indicador separado, nunca sumado al disponible
      expect(screen.getByRole("link", { name: /En metas/ })).toHaveAttribute("href", "/metas");
      expect(screen.getAllByText("$25,000").length).toBeGreaterThan(0);

      // El desglose completo solo aparece al abrir el botón progresivo
      expect(screen.queryByText("Patrimonio neto")).not.toBeInTheDocument();
      const toggle = screen.getByRole("button", { name: "Ver resumen completo" });
      fireEvent.click(toggle);
      const panel = document.getElementById(
        toggle.getAttribute("aria-controls") as string,
      ) as HTMLElement;

      expect(within(panel).getByText("Efectivo")).toBeInTheDocument();
      expect(within(panel).getByText("$4,380")).toBeInTheDocument();
      expect(within(panel).getByText("Débito")).toBeInTheDocument();
      expect(within(panel).getByText("$27,800")).toBeInTheDocument();
      expect(within(panel).getByText("Por cobrar")).toBeInTheDocument();
      expect(within(panel).getByText("$3,000")).toBeInTheDocument();
      expect(
        within(panel).getByText("Deuda total tarjetas (incl. MSI)"),
      ).toBeInTheDocument();
      // Patrimonio neto = disponible $32,180 + por cobrar $3,000 = $35,180
      expect(within(panel).getByText("Patrimonio neto")).toBeInTheDocument();
      expect(within(panel).getByText("$35,180")).toBeInTheDocument();
    });

    it("muestra indicador de tendencia neutral cuando el flujo neto del mes es exactamente cero", () => {
      // Mock estado donde ingresos y gastos son exactamente iguales y sin deudas del mes
      mockState.debts = [];
      mockState.fixedItems = [];
      mockState.transactions = [
        {
          id: "tx-eq-1",
          concept: "Ingreso igual",
          category: "Otros",
          amount: 5000,
          type: "income",
          date: "2026-10-10",
        },
        {
          id: "tx-eq-2",
          concept: "Gasto igual",
          category: "Otros",
          amount: 5000,
          type: "expense",
          date: "2026-10-12",
        },
      ];

      render(
        <MemoryRouter>
          <DashboardV2 />
        </MemoryRouter>
      );

      // Flujo neto mensual es 0, no debe llevar prefijo '+' ni '-'
      expect(screen.getAllByText("$0").length).toBeGreaterThan(0);
      expect(screen.getByText("(0.0%)")).toBeInTheDocument();
      expect(screen.queryByText("+$0")).not.toBeInTheDocument();
      expect(screen.queryByText("(+0.0%)")).not.toBeInTheDocument();
    });

    it("filtra deudas y abonos futuros para no contaminar balances de periodos pasados", () => {
      mockState.activeYear = 2026;
      mockState.activeMonth = 8; // Septiembre 2026

      mockState.debts = [
        {
          id: "debt-future",
          person: "Pedro Futuro",
          concept: "Préstamo futuro",
          amount: 10000,
          date: "2026-11-01",
          payments: [],
        },
        {
          id: "debt-past",
          person: "Laura Pasado",
          concept: "Préstamo en septiembre",
          amount: 6000,
          date: "2026-09-05",
          payments: [
            { id: "pay-oct", amount: 2000, date: "2026-10-01" }, // Pago en octubre
            { id: "pay-sep", amount: 1000, date: "2026-09-20" }, // Pago en septiembre
          ],
        },
      ];

      render(
        <MemoryRouter>
          <DashboardV2 />
        </MemoryRouter>
      );

      // En Septiembre:
      // - debt-future (noviembre) no se cuenta ($0)
      // - debt-past: $6,000 inicial - $1,000 pagado en septiembre = $5,000 por cobrar
      fireEvent.click(screen.getByRole("button", { name: "Ver resumen completo" }));
      const panelId = screen.getByRole("button", { name: "Ver resumen completo" }).getAttribute("aria-controls");
      const panel = document.getElementById(panelId as string) as HTMLElement;
      expect(within(panel).getByText("Por cobrar")).toBeInTheDocument();
      expect(within(panel).getByText("$5,000")).toBeInTheDocument();
      expect(within(panel).queryByText("$3,000")).not.toBeInTheDocument();
    });

    it("muestra 'Hoy' cuando el pago fijo programado vence el día actual", () => {
      const today = new Date();
      mockState.activeYear = today.getFullYear();
      mockState.activeMonth = today.getMonth();
      mockState.fixedItems = [
        {
          id: "fix-today",
          concept: "Suscripción Nube",
          category: "Servicios",
          amount: 299,
          type: "expense_fixed",
          active: true,
          startDate: `${today.getFullYear()}-01-01`,
          endDate: `${today.getFullYear()}-12-31`,
          priority: "medium",
          frequency: "monthly",
          payDay: today.getDate(), // hoy
        },
      ];

      render(
        <MemoryRouter>
          <DashboardV2 />
        </MemoryRouter>
      );

      expect(screen.getByText("Suscripción Nube")).toBeInTheDocument();
      expect(screen.getByText("Hoy")).toBeInTheDocument();
      expect(screen.queryByText("en 0d")).not.toBeInTheDocument();
    });

    it("muestra la meta prioritaria y su porcentaje de avance", () => {
      render(
        <MemoryRouter>
          <DashboardV2 />
        </MemoryRouter>
      );

      expect(screen.getByText("Meta Prioritaria")).toBeInTheDocument();
      expect(screen.getByText("Fondo de Emergencia")).toBeInTheDocument();
      expect(screen.getByText("50% completado")).toBeInTheDocument();
      expect(screen.getByText("Metas →")).toBeInTheDocument();
    });

    it("muestra la sección de distribución de liquidez (efectivo vs bancos)", () => {
      render(
        <MemoryRouter>
          <DashboardV2 />
        </MemoryRouter>
      );

      expect(screen.getByText("Distribución de Liquidez")).toBeInTheDocument();
      expect(screen.getByText("Efectivo")).toBeInTheDocument();
      expect(screen.getByText("Cuentas Bancarias")).toBeInTheDocument();
    });
  });

  describe("Modo de Privacidad (Ocultar Saldos)", () => {
    it("enmascara los montos con viñetas al hacer click en el botón de privacidad y persiste en sessionStorage", () => {
      sessionStorage.clear();
      render(
        <MemoryRouter>
          <DashboardV2 />
        </MemoryRouter>
      );

      const hideBtn = screen.getByLabelText("Ocultar saldos");
      expect(hideBtn).toBeInTheDocument();

      // Antes de ocultar, no debe haber viñetas enmascaradas
      expect(screen.queryAllByText("••••••").length).toBe(0);

      // Clic para ocultar
      fireEvent.click(hideBtn);

      // Ahora deben existir múltiples elementos enmascarados y haberse guardado en sessionStorage
      const masked = screen.getAllByText("••••••");
      expect(masked.length).toBeGreaterThan(0);
      expect(sessionStorage.getItem("fp_hide_balances")).toBe("true");
      expect(screen.getByLabelText("Mostrar saldos")).toBeInTheDocument();

      // Clic para volver a mostrar
      fireEvent.click(screen.getByLabelText("Mostrar saldos"));
      expect(screen.queryAllByText("••••••").length).toBe(0);
      expect(sessionStorage.getItem("fp_hide_balances")).toBe("false");
    });
  });

  describe("Enlaces a vistas unificadas", () => {
    it("enlaza liquidez a /cuentas y próximos pagos a /fijos sin tarjetas duplicadas de gasto/ingreso", () => {
      render(
        <MemoryRouter>
          <DashboardV2 />
        </MemoryRouter>
      );

      const accountsLink = screen.getByRole("link", { name: "Ver cuentas" });
      expect(accountsLink).toHaveAttribute("href", "/cuentas");
      expect(screen.getByText("Distribución de Liquidez")).toBeInTheDocument();

      const fixedLink = screen.getByRole("link", { name: "Ver fijos" });
      expect(fixedLink).toHaveAttribute("href", "/fijos");
      expect(screen.getByText("Próximos pagos")).toBeInTheDocument();

      expect(
        screen.queryByRole("button", { name: "Registrar gasto rápido" })
      ).not.toBeInTheDocument();
      expect(
        screen.queryByRole("button", { name: "Registrar ingreso rápido" })
      ).not.toBeInTheDocument();
    });
  });

  describe("Estados Vacíos", () => {
    it("muestra estado elegante cuando no hay transacciones en el mes", () => {
      mockState.transactions = [];

      render(
        <MemoryRouter>
          <DashboardV2 />
        </MemoryRouter>
      );

      expect(screen.getByText("Sin transacciones en este mes")).toBeInTheDocument();
      expect(screen.getByText("Nuevo Movimiento")).toBeInTheDocument();
    });

    it("muestra estado 'Al día en este mes' cuando no hay pagos fijos pendientes", () => {
      mockState.fixedItems = [];

      render(
        <MemoryRouter>
          <DashboardV2 />
        </MemoryRouter>
      );

      expect(screen.getByText("Al día en este mes")).toBeInTheDocument();
    });

    it("clasifica deudas 'yo_debo' en pasivos (Lo que debes) y 'me_deben' en activos (Por cobrar)", () => {
      mockState.accounts = [
        { id: "acc-1", name: "BBVA", type: "bank", initialBalance: 10000 },
      ];
      mockState.transactions = [];
      mockState.fixedItems = [];
      mockState.debts = [
        // me_deben: Alguien me debe 3,000 con 1,000 abonados -> 2,000 por cobrar (Activo)
        {
          id: "debt-receivable",
          person: "Pedro",
          concept: "Préstamo personal",
          amount: 3000,
          date: "2026-10-01T12:00:00.000Z",
          type: "me_deben",
          payments: [
            { id: "p-rec-1", amount: 1000, date: "2026-10-05T12:00:00.000Z" },
          ],
        },
        // yo_debo: Yo debo 5,000 con 1,500 abonados -> 3,500 pendiente por pagar (Pasivo)
        {
          id: "debt-payable",
          person: "Banco Santander",
          concept: "Crédito automotriz",
          amount: 5000,
          date: "2026-10-01T12:00:00.000Z",
          type: "yo_debo",
          payments: [
            { id: "p-pay-1", amount: 1500, date: "2026-10-10T12:00:00.000Z" },
          ],
        },
      ];

      render(
        <MemoryRouter>
          <DashboardV2 />
        </MemoryRouter>
      );

      // Saldo líquido en banco: 10,000 + 1,000 (abono recibido) - 1,500 (abono pagado) = 9,500
      // Disponible para usar = $9,500 (solo efectivo/débito)
      const hero = screen.getByRole("region", {
        name: "Resumen de tu dinero disponible",
      });
      expect(within(hero).getByText("Disponible para usar")).toBeInTheDocument();
      expect(within(hero).getByText("$9,500")).toBeInTheDocument();

      // Activos por cobrar (me_deben pendiente) = 2,000
      // Pasivos yo_debo pendientes = 3,500
      // Patrimonio neto: 9,500 + 2,000 - 3,500 = 8,000
      fireEvent.click(screen.getByRole("button", { name: "Ver resumen completo" }));
      const panelId = screen.getByRole("button", { name: "Ver resumen completo" }).getAttribute("aria-controls");
      const panel = document.getElementById(panelId as string) as HTMLElement;
      expect(within(panel).getByText("Por cobrar")).toBeInTheDocument();
      expect(within(panel).getByText("$2,000")).toBeInTheDocument();
      expect(within(panel).getByText("Patrimonio neto")).toBeInTheDocument();
      expect(within(panel).getByText("$8,000")).toBeInTheDocument();
    });
  });
});
