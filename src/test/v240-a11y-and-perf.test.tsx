import fs from "node:fs";
import path from "node:path";
import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { PresupuestosPage } from "@/components/presupuestos/PresupuestosPage";
import { BudgetsDashboardWidget } from "@/components/presupuestos/BudgetsDashboardWidget";
import { BudgetImpactBadge } from "@/components/presupuestos/BudgetImpactBadge";
import { ExportDialog } from "@/components/export/ExportDialog";
import type { Budget } from "@/lib/budgets";
import type { Account, Transaction } from "@/lib/finance";

const mockState = {
  budgets: [
    {
      id: "b-1",
      category: "Alimentación",
      amount: 4000,
      period: "monthly",
      alertThresholds: [80, 100],
      archived: false,
      createdAt: "2026-10-01T00:00:00Z",
      updatedAt: "2026-10-01T00:00:00Z",
    },
  ] as Budget[],
  transactions: [
    {
      id: "tx-1",
      type: "expense",
      concept: "Despensa",
      category: "Alimentación",
      amount: 3400,
      date: "2026-10-10",
      accountId: "acc-1",
    },
  ] as Transaction[],
  accounts: [
    { id: "acc-1", name: "BBVA", type: "bank", initialBalance: 10000 },
  ] as Account[],
  customCategories: [],
  fixedItems: [],
  debts: [],
  activeYear: 2026,
  activeMonth: 9,
  profile: { name: "Ana" },
  addBudget: vi.fn(),
  updateBudget: vi.fn(),
  removeBudget: vi.fn(),
  archiveBudget: vi.fn(),
};

vi.mock("@/hooks/useFinanceData", () => ({
  useFinanceData: () => mockState,
}));

describe("F5.2 — Accesibilidad, rendimiento y cierre SEC-021/F9-E", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("PresupuestosPage expone heading h1, barra progressbar accesible y buscador etiquetado", () => {
    render(
      <MemoryRouter>
        <PresupuestosPage />
      </MemoryRouter>,
    );

    expect(screen.getByRole("heading", { level: 1, name: /Presupuestos/i })).toBeInTheDocument();
    const bars = screen.getAllByRole("progressbar");
    expect(bars.length).toBeGreaterThanOrEqual(2);
    const catBar = screen.getByRole("progressbar", { name: /Alimentación/i });
    expect(catBar).toHaveAttribute("aria-valuenow", "85");
    expect(catBar).toHaveAttribute("aria-valuemin", "0");
    expect(catBar).toHaveAttribute("aria-valuemax", "100");
    expect(screen.getByRole("textbox", { name: /Buscar presupuesto/i })).toBeInTheDocument();
  });

  it("BudgetsDashboardWidget y BudgetImpactBadge están memoizados y usan ARIA semántico", () => {
    const reactMemoSymbol = Symbol.for("react.memo");
    expect((BudgetsDashboardWidget as unknown as { $$typeof?: symbol }).$$typeof).toBe(reactMemoSymbol);
    expect((BudgetImpactBadge as unknown as { $$typeof?: symbol }).$$typeof).toBe(reactMemoSymbol);

    render(
      <MemoryRouter>
        <BudgetsDashboardWidget mask={(s) => s} />
        <BudgetImpactBadge type="expense" category="Alimentación" amount={200} date="2026-10-15" />
      </MemoryRouter>,
    );

    expect(screen.getByRole("link", { name: /Ver todos/i })).toHaveAttribute("href", "/presupuestos");
    const status = screen.getByRole("status");
    expect(status).toHaveAttribute("aria-live", "polite");
  });

  it("ExportDialog cumple roles de diálogo, botones y checkboxes accesibles", () => {
    render(<ExportDialog open onOpenChange={vi.fn()} defaultFormat="csv" defaultScope="month" />);
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /CSV \(Excel\)/i })).toBeInTheDocument();
    const pdfBtn = screen.getByRole("button", { name: /PDF mensual/i });
    fireEvent.click(pdfBtn);
    expect(screen.getByLabelText(/Modo privado/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Omitir notas/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Anonimizar nombres/i)).toBeInTheDocument();
  });

  it("contrato SEC-021 / F9-E: vite.config.ts no emite stats.html dentro de dist/", () => {
    const viteCfg = fs.readFileSync(path.resolve(process.cwd(), "vite.config.ts"), "utf8");
    expect(viteCfg).not.toContain("dist/stats.html");
    expect(viteCfg).toContain('process.env.ANALYZE === "true"');
  });
});
