import { describe, expect, it } from "vitest";
import { constantTimeEqual } from "../../supabase/functions/send-reminders/secret-compare";

describe("send-reminders constant-time secret comparison (SEC-003)", () => {
  it("accepts identical secrets", async () => {
    await expect(constantTimeEqual("function-secret-value", "function-secret-value")).resolves.toBe(
      true,
    );
    await expect(constantTimeEqual("", "")).resolves.toBe(true);
  });

  it("rejects different secrets of the same length", async () => {
    await expect(constantTimeEqual("function-secret-value", "function-secret-valuX")).resolves.toBe(
      false,
    );
    await expect(constantTimeEqual("aaaaaaaa", "bbbbbbbb")).resolves.toBe(false);
  });

  it("rejects secrets with different lengths, prefixes and empty values", async () => {
    await expect(constantTimeEqual("short", "short-with-suffix")).resolves.toBe(false);
    await expect(constantTimeEqual("secret", "secret ")).resolves.toBe(false);
    await expect(constantTimeEqual("", "non-empty")).resolves.toBe(false);
  });

  it("compares UTF-8 secrets consistently", async () => {
    await expect(constantTimeEqual("señal-🔐", "señal-🔐")).resolves.toBe(true);
    await expect(constantTimeEqual("señal-🔐", "senal-🔐")).resolves.toBe(false);
  });
});
