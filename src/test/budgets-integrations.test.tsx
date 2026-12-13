import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import type { Budget } from "@/lib/budgets";
import type { Account, Transaction } from "@/lib/finance";
import { BudgetsDashboardWidget } from "@/components/presupuestos/BudgetsDashboardWidget";
import { BudgetImpactBadge } from "@/components/presupuestos/BudgetImpactBadge";

const mockFinance = {
  budgets: [] as Budget[],
  transactions: [] as Transaction[],
  accounts: [{ id: "acc-1", name: "BBVA", type: "bank", initialBalance: 10000 }] as Account[],
  customCategories: [],
  activeYear: 2026,
  activeMonth: 9, // Octubre (0-indexed)
};

vi.mock("@/hooks/useFinanceData", () => ({
  useFinanceData: () => mockFinance,
}));

function makeBudget(id: string, category: string, amount: number, archived = false): Budget {
  return {
    id,
    category,
    amount,
    period: "monthly",
    alertThresholds: [80, 100],
    archived,
    createdAt: "2026-10-01T00:00:00Z",
    updatedAt: "2026-10-01T00:00:00Z",
  };
}

function makeExpense(id: string, category: string, amount: number): Transaction {
  return {
    id,
    type: "expense",
    concept: id,
    category,
    amount,
    date: "2026-10-12",
    accountId: "acc-1",
  };
}

describe("F3.6 — BudgetsDashboardWidget & BudgetImpactBadge", () => {
  beforeEach(() => {
    mockFinance.budgets = [];
    mockFinance.transactions = [];
  });

  it("muestra CTA vacío con enlace a /presupuestos cuando no hay presupuestos activos", () => {
    mockFinance.budgets = [makeBudget("b-arch", "Viajes", 1000, true)];
    render(
      <MemoryRouter>
        <BudgetsDashboardWidget mask={(s) => s} />
      </MemoryRouter>,
    );
    expect(screen.getByText(/Sin presupuestos activos/i)).toBeInTheDocument();
    const link = screen.getByRole("link", { name: /Configurar presupuesto/i });
    expect(link).toHaveAttribute("href", "/presupuestos");
  });

  it("ordena y muestra solo top 3 presupuestos activos respetando mask", () => {
    mockFinance.budgets = [
      makeBudget("b-ok-low", "Educación", 1000),
      makeBudget("b-ok-high", "Ocio", 1000),
      makeBudget("b-warn", "Transporte", 1000),
      makeBudget("b-exc", "Alimentación", 1000),
    ];
    mockFinance.transactions = [
      makeExpense("tx-1", "Alimentación", 1200), // 120% exceeded
      makeExpense("tx-2", "Transporte", 850),   // 85% warning
      makeExpense("tx-3", "Ocio", 500),         // 50% ok
      makeExpense("tx-4", "Educación", 100),    // 10% ok (4th -> hidden)
    ];

    render(
      <MemoryRouter>
        <BudgetsDashboardWidget mask={() => "••••"} />
      </MemoryRouter>,
    );

    expect(screen.getByTestId("dashboard-budget-b-exc")).toBeInTheDocument();
    expect(screen.getByTestId("dashboard-budget-b-warn")).toBeInTheDocument();
    expect(screen.getByTestId("dashboard-budget-b-ok-high")).toBeInTheDocument();
    expect(screen.queryByTestId("dashboard-budget-b-ok-low")).not.toBeInTheDocument();
    expect(screen.getAllByText("••••").length).toBeGreaterThanOrEqual(3);
  });

  it("muestra BudgetImpactBadge solo para gastos que alcanzan warning o exceden límite", () => {
    mockFinance.budgets = [makeBudget("b-food", "Alimentación", 1000)];
    mockFinance.transactions = [makeExpense("tx-1", "Alimentación", 700)];

    // Income never renders badge
    const { rerender } = render(
      <BudgetImpactBadge type="income" category="Alimentación" amount={500} date="2026-10-15" />,
    );
    expect(screen.queryByTestId("budget-impact-badge")).not.toBeInTheDocument();

    // Transfer never renders badge
    rerender(
      <BudgetImpactBadge type="transfer" category="Alimentación" amount={500} date="2026-10-15" />,
    );
    expect(screen.queryByTestId("budget-impact-badge")).not.toBeInTheDocument();

    // Small expense stays ok (700 + 50 = 75% < 80%)
    rerender(
      <BudgetImpactBadge type="expense" category="Alimentación" amount={50} date="2026-10-15" />,
    );
    expect(screen.queryByTestId("budget-impact-badge")).not.toBeInTheDocument();

    // Warning (700 + 150 = 85%)
    rerender(
      <BudgetImpactBadge type="expense" category="Alimentación" amount={150} date="2026-10-15" />,
    );
    const badgeWarn = screen.getByRole("status");
    expect(badgeWarn).toHaveTextContent(/Alcanzarías 85%/i);

    // Exceeded (700 + 400 = 110%)
    rerender(
      <BudgetImpactBadge type="expense" category="Alimentación" amount={400} date="2026-10-15" />,
    );
    const badgeExc = screen.getByRole("status");
    expect(badgeExc).toHaveTextContent(/Excederías tu presupuesto/i);
  });
});
