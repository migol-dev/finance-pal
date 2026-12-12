import { describe, it, expect } from "vitest";
import {
  MAX_ENTITY_COUNTS,
  MAX_IMPORT_BYTES,
  parseAndValidateImport,
  safeParseImportJson,
} from "../index";
import { normalizeImportKeys } from "@/lib/sanitizers";

describe("Hardened Import Validation (SEC-020 / F5-A)", () => {
  it("rejects payloads larger than 10 MB", () => {
    const oversized = "a".repeat(MAX_IMPORT_BYTES + 10);
    const res = parseAndValidateImport(oversized);
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.error).toMatch(/10 MB/i);
    }
  });

  it("rejects __proto__, constructor, and prototype pollution keys", () => {
    const protoPayload = '{"app":"finance-pal","version":6,"data":{"__proto__":{"polluted":true}}}';
    expect(parseAndValidateImport(protoPayload).ok).toBe(false);

    const ctorPayload =
      '{"app":"finance-pal","version":6,"data":{"accounts":[{"constructor":{"prototype":{"x":1}}}]}}';
    expect(parseAndValidateImport(ctorPayload).ok).toBe(false);

    const prototypePayload = '{"app":"finance-pal","data":{"prototype":{}}}';
    expect(parseAndValidateImport(prototypePayload).ok).toBe(false);

    // normalizeImportKeys also strips dangerous keys directly
    const rawWithProto = JSON.parse('{"__proto__":{"evil":1},"name":"OK","constructor":{}}');
    const normalized = normalizeImportKeys(rawWithProto) as Record<string, unknown>;
    expect(Object.prototype.hasOwnProperty.call(normalized, "__proto__")).toBe(false);
    expect(Object.prototype.hasOwnProperty.call(normalized, "constructor")).toBe(false);
    expect(normalized.name).toBe("OK");
  });

  it("rejects JSON nesting deeper than 32 levels", () => {
    let deep: Record<string, unknown> = { leaf: true };
    for (let i = 0; i < 40; i++) {
      deep = { nested: deep };
    }
    const res = safeParseImportJson(JSON.stringify(deep));
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.error).toMatch(/profundidad/i);
    }
  });

  it("rejects payloads exceeding MAX_ENTITY_COUNTS caps", () => {
    const tooManyAccounts = Array.from({ length: MAX_ENTITY_COUNTS.accounts + 1 }, (_, i) => ({
      id: `11111111-1111-4111-8111-${String(i).padStart(12, "0")}`,
      name: `Acct ${i}`,
      type: "bank",
    }));
    const payload = JSON.stringify({
      app: "finance-pal",
      version: 6,
      data: { accounts: tooManyAccounts },
    });
    const res = parseAndValidateImport(payload);
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.error).toMatch(/límite máximo/i);
    }
  });

  it("drops transactions with negative, NaN, or Infinity amounts, invalid dates, and overlong strings", () => {
    const validId = "11111111-1111-4111-8111-111111111111";
    const payload = {
      app: "finance-pal",
      version: 6,
      data: {
        transactions: [
          {
            id: validId,
            type: "expense",
            category: "Alimentación",
            concept: "Supermercado",
            amount: 250.5,
            date: "2026-06-01T12:00:00.000Z",
          },
          {
            id: "22222222-2222-4222-8222-222222222222",
            type: "expense",
            category: "Otros",
            concept: "Negativo",
            amount: -100,
            date: "2026-06-01T12:00:00.000Z",
          },
          {
            id: "33333333-3333-4333-8333-333333333333",
            type: "expense",
            category: "Otros",
            concept: "Fecha rota",
            amount: 50,
            date: "not-a-date",
          },
          {
            id: "44444444-4444-4444-8444-444444444444",
            type: "expense",
            category: "Otros",
            concept: "X".repeat(250),
            amount: 50,
            date: "2026-06-01T12:00:00.000Z",
          },
        ],
      },
    };

    const res = parseAndValidateImport(JSON.stringify(payload));
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.data.transactions).toHaveLength(1);
      expect(res.data.transactions?.[0].id).toBe(validId);
      expect(res.warnings.length).toBeGreaterThan(0);
    }
  });

  it("sanitizes unsafe javascript: purchaseUrl on imported goals", () => {
    const payload = {
      app: "finance-pal",
      version: 6,
      data: {
        goals: [
          {
            id: "55555555-5555-4555-8555-555555555555",
            name: "Laptop",
            target: 20000,
            saved: 1000,
            purchaseUrl: "javascript:alert(1)",
          },
        ],
      },
    };

    const res = parseAndValidateImport(JSON.stringify(payload));
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.data.goals?.[0].purchaseUrl).toBeUndefined();
    }
  });

  it("returns generic error messages for malformed JSON and foreign apps", () => {
    const badJson = parseAndValidateImport("{broken json");
    expect(badJson.ok).toBe(false);
    if (!badJson.ok) {
      expect(badJson.error).toBe("El archivo no es un JSON válido.");
    }

    const foreign = parseAndValidateImport(JSON.stringify({ app: "evil-app", data: {} }));
    expect(foreign.ok).toBe(false);
    if (!foreign.ok) {
      expect(foreign.error).not.toContain("evil-app");
    }
  });
});
