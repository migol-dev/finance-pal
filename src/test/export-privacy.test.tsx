import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useFinance } from "@/store/finance-store";
import { DatosSection } from "@/pages/ajustes/secciones/DatosSection";

vi.mock("@/context/AuthContext", () => ({
  useAuth: () => ({ session: null, user: null }),
}));

describe("Export Privacy Defaults & UI Toggles (SEC-018 / F10-A)", () => {
  beforeEach(() => {
    useFinance.getState().resetAll();
    useFinance.setState({
      profile: {
        name: "Ana Pérez",
        email: "ana@example.com",
        currency: "MXN",
      },
      accounts: [
        {
          id: "11111111-1111-4111-8111-111111111111",
          name: "BBVA Nómina",
          type: "bank",
          initialBalance: 5000,
          clabe: "012180001234567890",
          bank: "BBVA",
          holderName: "Ana Pérez",
        },
      ],
      transactions: [
        {
          id: "22222222-2222-4222-8222-222222222222",
          type: "expense",
          category: "Servicios",
          concept: "Renta",
          amount: 8000,
          date: "2026-10-01T12:00:00.000Z",
          note: "Departamento centro",
          externalPayee: { name: "Carlos", bank: "Santander", clabe: "014180009876543210" },
          receipt: "data:image/png;base64,iVBORw0KGgo=",
        },
      ],
      debts: [
        {
          id: "33333333-3333-4333-8333-333333333333",
          person: "Luis Gómez",
          concept: "Cena",
          amount: 500,
          date: "2026-10-02T12:00:00.000Z",
          note: "Nota privada deuda",
          payments: [
            {
              id: "44444444-4444-4444-8444-444444444444",
              amount: 200,
              date: "2026-10-05T12:00:00.000Z",
              note: "AbonoSPEI",
              externalPayee: { name: "Luis", bank: "Banorte", clabe: "072180001122334455" },
            },
          ],
        },
      ],
    });
  });

  it("omits email and bank details by default when exportData() is called with no arguments", () => {
    const exported = JSON.parse(useFinance.getState().exportData());
    expect(exported.scopes.excludeEmail).toBe(true);
    expect(exported.scopes.excludeBankDetails).toBe(true);
    expect(exported.data.profile.email).toBeUndefined();
    expect(exported.data.accounts[0].clabe).toBeUndefined();
    expect(exported.data.accounts[0].bank).toBeUndefined();
    expect(exported.data.accounts[0].holderName).toBeUndefined();
    expect(exported.data.transactions[0].externalPayee).toBeUndefined();
    expect(exported.data.debts[0].payments[0].externalPayee).toBeUndefined();
    expect(exported.data.transactions[0].receipt).toBe("data:image/png;base64,iVBORw0KGgo=");
  });

  it("includes email and bank details only when explicitly opted in", () => {
    const exported = JSON.parse(
      useFinance.getState().exportData({ excludeEmail: false, excludeBankDetails: false })
    );
    expect(exported.data.profile.email).toBe("ana@example.com");
    expect(exported.data.accounts[0].clabe).toBe("012180001234567890");
    expect(exported.data.accounts[0].bank).toBe("BBVA");
    expect(exported.data.transactions[0].externalPayee?.name).toBe("Carlos");
  });

  it("strips receipts when excludeReceipts is enabled and anonymizes names/notes when anonymizeSensitiveFields is enabled", () => {
    const noReceipts = JSON.parse(useFinance.getState().exportData({ excludeReceipts: true }));
    expect(noReceipts.data.transactions[0].receipt).toBeUndefined();

    const anon = JSON.parse(useFinance.getState().exportData({ anonymizeSensitiveFields: true }));
    expect(anon.data.profile).toEqual({ name: "Usuario", currency: "MXN" });
    expect(anon.data.accounts[0].name).toBe("Cuenta #1");
    expect(anon.data.debts[0].person).toBe("Contacto #1");
    expect(anon.data.debts[0].note).toBeUndefined();
    expect(anon.data.transactions[0].note).toBeUndefined();
    expect(anon.data.transactions[0].receipt).toBeUndefined();
  });

  it("renders visible privacy toggles checked by default in DatosSection export dialog", async () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <DatosSection onBack={vi.fn()} />
      </QueryClientProvider>
    );

    fireEvent.click(screen.getByRole("button", { name: /Exportar respaldo/i }));

    expect(await screen.findByText("Privacidad del respaldo")).toBeInTheDocument();
    const emailCb = screen.getByRole("checkbox", { name: /Omitir correo electrónico/i });
    const bankCb = screen.getByRole("checkbox", { name: /Omitir datos bancarios/i });
    const receiptsCb = screen.getByRole("checkbox", { name: /Omitir comprobantes adjuntos/i });
    const anonCb = screen.getByRole("checkbox", { name: /Anonimizar cuentas/i });

    expect(emailCb).toHaveAttribute("data-state", "checked");
    expect(bankCb).toHaveAttribute("data-state", "checked");
    expect(receiptsCb).toHaveAttribute("data-state", "unchecked");
    expect(anonCb).toHaveAttribute("data-state", "unchecked");
  });
});
