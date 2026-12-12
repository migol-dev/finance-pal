import { describe, it, expect, vi } from "vitest";
import { sanitizeForLog, sanitizeStringForLog } from "@/lib/log-sanitizer";
import { ErrorCodes, logger } from "@/lib/app-error";

describe("F2.6 — PII log sanitizer & logger integration", () => {
  it("redacta correos, JWTs, Bearer tokens, CLABEs y data URLs en cadenas", () => {
    const raw = [
      "User miguel.angel@example.com failed",
      "Authorization: Bearer abcdef1234567890",
      "jwt eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTYifQ.signaturepart123",
      "clabe 012180001234567899",
      "img data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAA",
    ].join(" | ");

    const cleaned = sanitizeStringForLog(raw);
    expect(cleaned).toContain("m***@example.com");
    expect(cleaned).not.toContain("miguel.angel@example.com");
    expect(cleaned).toContain("Bearer [REDACTED]");
    expect(cleaned).not.toContain("abcdef1234567890");
    expect(cleaned).toContain("[REDACTED_JWT]");
    expect(cleaned).not.toContain("signaturepart123");
    expect(cleaned).toContain("[REDACTED_CLABE]");
    expect(cleaned).not.toContain("012180001234567899");
    expect(cleaned).toContain("[REDACTED_DATA_URL]");
    expect(cleaned).not.toContain("iVBORw0KGgo");
  });

  it("redacta claves sensibles anidadas, objetos Error y referencias circulares sin fallar", () => {
    const circular: Record<string, unknown> = {
      safeField: "ok",
      password: "SuperSecretPassword!",
      email: "victima@dominio.com",
      nested: {
        access_token: "secret-tok",
        clabe: "012345678901234567",
        clientId: "fp-device-abc",
      },
      err: new Error("Failed for Bearer mysecretjwt999 at user@test.io"),
    };
    circular.self = circular;

    const sanitized = sanitizeForLog(circular) as Record<string, unknown>;
    expect(sanitized.safeField).toBe("ok");
    expect(sanitized.password).toBe("[REDACTED]");
    expect(sanitized.email).toBe("v***@dominio.com");
    expect(sanitized.self).toBe("[Circular]");

    const nested = sanitized.nested as Record<string, unknown>;
    expect(nested.access_token).toBe("[REDACTED]");
    expect(nested.clabe).toBe("[REDACTED]");
    expect(nested.clientId).toBe("[REDACTED]");

    const err = sanitized.err as { message: string };
    expect(err.message).toContain("Bearer [REDACTED]");
    expect(err.message).toContain("u***@test.io");
  });

  it("logger en app-error sanitiza contexto y mensaje antes de guardar o emitir", () => {
    const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      logger.error("Auth failed for user@financepal.com", ErrorCodes.AUTH_SESSION_EXPIRED, {
        token: "secret-token-value",
        detail: "Bearer secretbearervalue123",
      });

      const logs = logger.getLogs();
      const latest = logs[logs.length - 1];
      expect(latest.message).toContain("u***@financepal.com");
      expect(latest.message).not.toContain("user@financepal.com");
      expect(latest.context?.token).toBe("[REDACTED]");
      expect(latest.context?.detail).toBe("Bearer [REDACTED]");
      expect(errSpy).toHaveBeenCalledTimes(1);
    } finally {
      errSpy.mockRestore();
    }
  });
});
