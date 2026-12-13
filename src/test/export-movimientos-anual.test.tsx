import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { MovimientosV2 } from "@/components/movimientos/MovimientosV2";
import { AnualV2 } from "@/components/anual/AnualV2";
import { UTF8_BOM, type DeliverExportRequest } from "@/lib/export";
import type { Account, Debt, FixedItem, Goal, Transaction } from "@/lib/finance";

class MockResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}
global.ResizeObserver = MockResizeObserver as unknown as typeof ResizeObserver;

const { mockDeliver } = vi.hoisted(() => ({
  mockDeliver: vi.fn(async (_req: DeliverExportRequest) => "downloaded" as const),
}));

vi.mock("@/lib/export/deliver", () => ({
  deliverExportFile: mockDeliver,
}));

const mockState = {
  accounts: [
    { id: "a1", name: "BBVA", type: "bank", initialBalance: 5000 },
  ] as Account[],
  transactions: [
    {
      id: "tx-1",
      type: "expense",
      concept: '=HYPERLINK("http://evil.example","Café")',
      category: "Alimentación",
      amount: 120,
      date: "2026-10-10",
      accountId: "a1",
      paymentMethod: "card",
    },
    {
      id: "tx-2",
      type: "income",
      concept: "Nómina mensual",
      category: "Trabajo / Sueldo",
      amount: 9000,
      date: "2026-10-11",
      accountId: "a1",
      paymentMethod: "transfer",
    },
  ] as Transaction[],
  fixedItems: [] as FixedItem[],
  goals: [] as Goal[],
  debts: [] as Debt[],
  budgets: [],
  activeYear: 2026,
  activeMonth: 9,
  customCategories: [],
  profile: { name: "Test" },
};

vi.mock("@/hooks/useFinanceData", () => ({
  useFinanceData: () => ({
    ...mockState,
    setActive: vi.fn(),
    addTx: vi.fn(),
    updateTx: vi.fn(),
    removeTx: vi.fn(),
    removeDebt: vi.fn(),
    removeDebtPayment: vi.fn(),
    syncInlineReceipt: vi.fn(),
    addCustomCategory: vi.fn(),
  }),
}));

describe("F4.3 / F4.5 — Exportación CSV desde ExportDialog en Movimientos y Anual", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("MovimientosV2 abre ExportDialog preseleccionado en vista filtrada y neutraliza fórmulas", async () => {
    render(
      <MemoryRouter>
        <MovimientosV2 />
      </MemoryRouter>,
    );

    const search = screen.getByPlaceholderText(/Buscar por concepto/i);
    fireEvent.change(search, { target: { value: "HYPERLINK" } });

    fireEvent.click(screen.getByRole("button", { name: /Exportar vista/i }));
    fireEvent.click(await screen.findByRole("button", { name: /Exportar archivo/i }));

    await waitFor(() => {
      expect(mockDeliver).toHaveBeenCalledTimes(1);
    });
    const req = mockDeliver.mock.calls[0][0];
    expect(req.filename).toBe("movimientos-2026-10.csv");
    expect(String(req.content).startsWith(UTF8_BOM)).toBe(true);
    expect(String(req.content)).toContain('"\'=HYPERLINK(""http://evil.example"",""Café"")"');
    expect(String(req.content)).not.toContain("Nómina mensual");
  });

  it("AnualV2 abre ExportDialog en resumen anual y entrega CSV RFC 4180 con BOM UTF-8", async () => {
    render(
      <MemoryRouter>
        <AnualV2 />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole("button", { name: /Exportar CSV/i }));
    fireEvent.click(await screen.findByRole("button", { name: /Exportar archivo/i }));

    await waitFor(() => {
      expect(mockDeliver).toHaveBeenCalledTimes(1);
    });
    const req = mockDeliver.mock.calls[0][0];
    expect(req.filename).toBe("resumen-2026.csv");
    expect(String(req.content).startsWith(UTF8_BOM)).toBe(true);
    expect(String(req.content)).toContain("TOTAL,9000,120,0,8880,0");
  });
});
