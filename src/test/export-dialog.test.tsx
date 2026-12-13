import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { ExportDialog } from "@/components/export/ExportDialog";
import type { DeliverExportRequest } from "@/lib/export";
import type { Budget } from "@/lib/budgets";
import type { Account, Debt, FixedItem, Transaction } from "@/lib/finance";

const { mockDeliver } = vi.hoisted(() => ({
  mockDeliver: vi.fn(async (_req: DeliverExportRequest) => "downloaded" as const),
}));

vi.mock("@/lib/export/deliver", () => ({
  deliverExportFile: mockDeliver,
}));

const mockState = {
  accounts: [
    { id: "a1", name: "BBVA Nómina", type: "bank", initialBalance: 15000 },
  ] as Account[],
  transactions: [
    {
      id: "tx-1",
      type: "expense",
      concept: "Despensa semanal",
      category: "Alimentación",
      amount: 1450,
      date: "2026-10-12",
      accountId: "a1",
      note: "Nota confidencial",
      externalPayee: { name: "Proveedor Privado" },
    },
  ] as Transaction[],
  budgets: [
    {
      id: "b-1",
      category: "Alimentación",
      amount: 3000,
      period: "monthly",
      alertThresholds: [80, 100],
      archived: false,
      createdAt: "2026-10-01T00:00:00Z",
      updatedAt: "2026-10-01T00:00:00Z",
    },
  ] as Budget[],
  fixedItems: [] as FixedItem[],
  debts: [] as Debt[],
  activeYear: 2026,
  activeMonth: 9,
  profile: { name: "Carlos Ruiz" },
};

vi.mock("@/hooks/useFinanceData", () => ({
  useFinanceData: () => mockState,
}));

describe("F4.5 — ExportDialog unificado (CSV, PDF dinámico y privacidad)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("aplica modo privado y omisión de notas/beneficiarios al exportar CSV", async () => {
    const onOpenChange = vi.fn();
    render(
      <ExportDialog
        open
        onOpenChange={onOpenChange}
        defaultFormat="csv"
        defaultScope="month"
      />,
    );

    fireEvent.click(screen.getByLabelText(/Modo privado/i));
    fireEvent.click(screen.getByLabelText(/Omitir notas/i));
    fireEvent.click(screen.getByRole("button", { name: /Exportar archivo/i }));

    await waitFor(() => {
      expect(mockDeliver).toHaveBeenCalledTimes(1);
    });
    const req = mockDeliver.mock.calls[0][0];
    expect(req.mimeType).toContain("text/csv");
    expect(String(req.content)).toContain("••••");
    expect(String(req.content)).not.toContain("1450");
    expect(String(req.content)).not.toContain("Nota confidencial");
    expect(String(req.content)).not.toContain("Proveedor Privado");
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("carga reporte PDF mensual bajo demanda y oculta PII/montos cuando modo privado está activo", async () => {
    const onOpenChange = vi.fn();
    render(
      <ExportDialog
        open
        onOpenChange={onOpenChange}
        defaultFormat="csv"
        defaultScope="month"
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /PDF mensual/i }));
    expect(screen.getByText(/Secciones del PDF/i)).toBeInTheDocument();

    fireEvent.click(screen.getByLabelText(/Modo privado/i));
    fireEvent.click(screen.getByLabelText(/Anonimizar nombres/i));
    fireEvent.click(screen.getByRole("button", { name: /Exportar archivo/i }));

    await waitFor(() => {
      expect(mockDeliver).toHaveBeenCalledTimes(1);
    });
    const req = mockDeliver.mock.calls[0][0];
    expect(req.mimeType).toBe("application/pdf");
    expect(req.filename).toBe("finance-pal-reporte-2026-10.pdf");
    expect(req.content).toBeInstanceOf(Uint8Array);
    const raw = Array.from(req.content as Uint8Array, (b) => String.fromCharCode(b)).join("");
    expect(raw.startsWith("%PDF-1.4")).toBe(true);
    expect(raw).not.toContain("1,450");
    expect(raw).not.toContain("Carlos Ruiz");
    expect(raw).not.toContain("BBVA");
  });
});
