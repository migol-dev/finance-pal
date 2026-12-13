import { describe, it, expect, beforeEach, vi } from "vitest";
import { Capacitor } from "@capacitor/core";
import { Directory, Encoding, Filesystem } from "@capacitor/filesystem";
import { Share } from "@capacitor/share";
import {
  UTF8_BOM,
  buildCsv,
  escapeCsvCell,
  neutralizeFormulaString,
  formatIsoDate,
  formatCsvAmount,
  buildTransactionsCsv,
  buildAnnualSummaryCsv,
  deliverExportFile,
  sanitizeExportFilename,
} from "../index";
import type { Account, Transaction } from "@/lib/finance";

vi.mock("@capacitor/core", () => ({
  Capacitor: { isNativePlatform: vi.fn(() => false) },
}));

vi.mock("@capacitor/filesystem", () => ({
  Directory: { Cache: "CACHE", Data: "DATA" },
  Encoding: { UTF8: "utf8" },
  Filesystem: {
    writeFile: vi.fn(async () => ({ uri: "file:///cache/exports/report.csv" })),
  },
}));

vi.mock("@capacitor/share", () => ({
  Share: {
    share: vi.fn(async () => ({})),
  },
}));

describe("F4.2 — Núcleo CSV RFC 4180, seguridad y entrega", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(Capacitor.isNativePlatform).mockReturnValue(false);
  });

  it("emite BOM UTF-8, conserva acentos y escapa RFC 4180 con CRLF", () => {
    const csv = buildCsv(
      ["Concepto", "Nota"],
      [["Alimentación \"orgánica\"", "Línea 1,\nLínea 2 en año"]],
    );
    expect(csv.startsWith(UTF8_BOM)).toBe(true);
    expect(csv).toContain("\r\n");
    expect(csv).toContain('"Alimentación ""orgánica"""');
    expect(csv).toContain('"Línea 1,\nLínea 2 en año"');
    expect(buildCsv(["A"], [["x"]], { bom: false }).startsWith(UTF8_BOM)).toBe(false);
  });

  it("neutraliza inyección de fórmulas OWASP (=, +, -, @, tab, CR y espacios previos)", () => {
    const vectors = [
      '=HYPERLINK("http://evil.example","Click")',
      "+cmd|' /C calc'!A0",
      "-2+3",
      "@SUM(1+1)",
      "\t=1+1",
      "\r=1+1",
      "   =IMPORTXML()",
    ];
    for (const v of vectors) {
      const safe = neutralizeFormulaString(v);
      expect(safe.startsWith("'")).toBe(true);
      const cell = escapeCsvCell(v);
      expect(cell.replace(/^"/, "").startsWith("'")).toBe(true);
    }
    expect(escapeCsvCell(-125.5)).toBe("-125.5");
    expect(formatCsvAmount(1234.5)).toBe("1234.50");
    expect(formatIsoDate("2026-10-05T14:30:00.000Z")).toBe("2026-10-05");
  });

  it("construye CSV de transacciones con privacidad y traspasos", () => {
    const accounts: Account[] = [
      { id: "a1", name: "BBVA Nómina", type: "bank", initialBalance: 1000 },
      { id: "a2", name: "Efectivo", type: "cash", initialBalance: 500 },
    ];
    const txs: Transaction[] = [
      {
        id: "t1",
        type: "transfer",
        concept: '=HYPERLINK("x","y")',
        category: "Traspaso",
        amount: 250,
        date: "2026-10-12",
        accountId: "a1",
        transferToAccountId: "a2",
        paymentMethod: "cash",
        note: "Secreto",
        externalPayee: { name: "Pedro", bank: "BBVA" },
      },
    ];

    const full = buildTransactionsCsv(txs, accounts);
    expect(full).toContain('"\'=HYPERLINK(""x"",""y"")"');
    expect(full).toContain("Traspaso");
    expect(full).toContain("250.00");
    expect(full).toContain("BBVA Nómina");
    expect(full).toContain("Efectivo");
    expect(full).toContain("Pedro");
    expect(full).toContain("Secreto");

    const priv = buildTransactionsCsv(txs, accounts, {
      hideAmounts: true,
      excludeNotes: true,
      excludePayee: true,
      anonymizeAccounts: true,
    });
    expect(priv).toContain("••••");
    expect(priv).not.toContain("250.00");
    expect(priv).not.toContain("BBVA Nómina");
    expect(priv).toContain("Cuenta 1");
    expect(priv).toContain("Cuenta 2");
    expect(priv).not.toContain("Pedro");
    expect(priv).not.toContain("Secreto");
  });

  it("construye CSV anual con punto decimal y totales", () => {
    const csv = buildAnnualSummaryCsv(
      [{ mes: "Ene", Ingresos: 1000, Gastos: 400, Ahorros: 200, Neto: 400, Tasa: 20 }],
      { income: 1000, expense: 400, saving: 200, net: 400 },
      20,
    );
    expect(csv.startsWith(UTF8_BOM)).toBe(true);
    expect(csv).toContain("Ene,1000,400,200,400,20");
    expect(csv).toContain("TOTAL,1000,400,200,400,20");
  });

  it("entrega archivo vía Blob en Web y Directory.Cache/exports en Capacitor Android", async () => {
    const createUrl = vi.fn(() => "blob:test-url");
    const revokeUrl = vi.fn();
    Object.defineProperty(URL, "createObjectURL", { value: createUrl, configurable: true });
    Object.defineProperty(URL, "revokeObjectURL", { value: revokeUrl, configurable: true });

    const webRes = await deliverExportFile({
      filename: "../evil/report.csv",
      mimeType: "text/csv;charset=utf-8;",
      content: "a,b",
    });
    expect(webRes).toBe("downloaded");
    expect(createUrl).toHaveBeenCalledTimes(1);
    expect(sanitizeExportFilename("../evil/report.csv")).not.toContain("..");

    vi.mocked(Capacitor.isNativePlatform).mockReturnValue(true);
    const nativeRes = await deliverExportFile({
      filename: "report.pdf",
      mimeType: "application/pdf",
      content: new Uint8Array([37, 80, 68, 70]),
      title: "Reporte",
    });
    expect(nativeRes).toBe("shared");
    expect(Filesystem.writeFile).toHaveBeenCalledWith(
      expect.objectContaining({
        path: "exports/report.pdf",
        directory: Directory.Cache,
        recursive: true,
      }),
    );
    expect(Share.share).toHaveBeenCalledTimes(1);

    await deliverExportFile({
      filename: "report.csv",
      mimeType: "text/csv",
      content: "hola",
    });
    expect(Filesystem.writeFile).toHaveBeenLastCalledWith(
      expect.objectContaining({
        path: "exports/report.csv",
        encoding: Encoding.UTF8,
      }),
    );
  });
});
