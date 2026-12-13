import fs from "node:fs";
import path from "node:path";
import { describe, it, expect } from "vitest";
import { generateMonthlyReportPdf } from "../pdf";
import type { Budget } from "@/lib/budgets";
import type { Account, Transaction } from "@/lib/finance";

function decodePdfBytes(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => String.fromCharCode(b)).join("");
}

describe("F4.4 — Reporte PDF mensual puro TS y Android FileProvider (F8-B)", () => {
  const accounts: Account[] = [
    { id: "acc-1", name: "BBVA Nómina", type: "bank", initialBalance: 20000 },
    { id: "acc-2", name: "Cartera Efectivo", type: "cash", initialBalance: 1000 },
  ];

  const transactions: Transaction[] = [
    {
      id: "inc-1",
      type: "income",
      concept: "Nómina",
      category: "Trabajo / Sueldo",
      amount: 15000,
      date: "2026-10-01",
      accountId: "acc-1",
    },
    {
      id: "exp-1",
      type: "expense",
      concept: "Despensa orgánica y café",
      category: "Alimentación",
      amount: 3456,
      date: "2026-10-08",
      accountId: "acc-1",
    },
    {
      id: "tr-1",
      type: "transfer",
      concept: "Retiro cajero",
      category: "Traspaso",
      amount: 9876,
      date: "2026-10-10",
      accountId: "acc-1",
      transferToAccountId: "acc-2",
      paymentMethod: "cash",
    },
  ];

  const budgets: Budget[] = [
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
  ];

  it("genera PDF 1.4 válido con secciones clave, acentos WinAnsi y sin inflar totales por traspasos", () => {
    const res = generateMonthlyReportPdf({
      year: 2026,
      month: 9,
      transactions,
      accounts,
      budgets,
      profileName: "María López",
    });

    const raw = decodePdfBytes(res.bytes);
    expect(res.filename).toBe("finance-pal-reporte-2026-10.pdf");
    expect(res.pageCount).toBeGreaterThanOrEqual(1);
    expect(raw.startsWith("%PDF-1.4")).toBe(true);
    expect(raw).toContain("\nxref\n");
    expect(raw).toContain("%%EOF");
    expect(raw).toContain("Categor");
    expect(raw).toContain("Presupuestos vs Real");
    expect(raw).toContain("Principales movimientos");
    expect(raw).toContain("Mar\xed"); // WinAnsi í in María
    // El ingreso real es $15,000 (traspaso 9,876 NO infla ingresos/gastos)
    expect(raw).toContain("15,000");
    expect(raw).toContain("3,456");
    expect(raw).toContain("Alerta");
  });

  it("en modo privado omite montos reales, nombre de perfil y nombres de cuentas", () => {
    const res = generateMonthlyReportPdf({
      year: 2026,
      month: 9,
      transactions,
      accounts,
      budgets,
      profileName: "María López",
      privacy: {
        hideAmounts: true,
        excludeProfileName: true,
        anonymizeAccounts: true,
        excludeNotes: true,
        excludePayee: true,
      },
    });

    const raw = decodePdfBytes(res.bytes);
    expect(raw).toContain("\x95\x95\x95\x95"); // WinAnsi bullet mask ••••
    expect(raw).not.toContain("15,000");
    expect(raw).not.toContain("3,456");
    expect(raw).not.toContain("4,000");
    expect(raw).not.toContain("9,876");
    expect(raw).not.toContain("Mar\xed");
    expect(raw).not.toContain("BBVA");
    expect(raw).not.toContain("Cartera");
  });

  it("contrato F8-B: android file_paths.xml restringe FileProvider únicamente a cache/exports", () => {
    const xmlPath = path.resolve(
      process.cwd(),
      "android/app/src/main/res/xml/file_paths.xml"
    );
    const xml = fs.readFileSync(xmlPath, "utf8");
    expect(xml).toContain('<cache-path name="exports" path="exports/" />');
    expect(xml).not.toContain("external-path");
    expect(xml).not.toContain("files-path");
    expect(xml).not.toContain('path="."');
  });
});
