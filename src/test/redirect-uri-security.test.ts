import { describe, expect, it } from "vitest";
import { DEV_REDIRECT_PORTS, isValidRedirectUri } from "@/pages/login/auth-helpers";

describe("isValidRedirectUri — redirect hardening (SEC-012)", () => {
  it("accepts localhost only on /auth/callback and only with the known dev ports", () => {
    for (const port of DEV_REDIRECT_PORTS) {
      expect(isValidRedirectUri(`http://localhost:${port}/auth/callback`)).toBe(true);
      expect(isValidRedirectUri(`http://127.0.0.1:${port}/auth/callback`)).toBe(true);
    }

    expect(isValidRedirectUri("http://localhost:9999/auth/callback")).toBe(false);
    expect(isValidRedirectUri("http://localhost/auth/callback")).toBe(false);
    expect(isValidRedirectUri("http://localhost:5173/evil")).toBe(false);
    expect(isValidRedirectUri("http://localhost:5173/auth/callback/extra")).toBe(false);
    expect(isValidRedirectUri("http://127.0.0.1:9999/auth/callback")).toBe(false);
  });

  it("rejects non-http localhost, lookalike hosts and private network origins", () => {
    expect(isValidRedirectUri("https://localhost:5173/auth/callback")).toBe(false);
    expect(isValidRedirectUri("http://localhost.evil.com:5173/auth/callback")).toBe(false);
    expect(isValidRedirectUri("http://evil.localhost:5173/auth/callback")).toBe(false);
    expect(isValidRedirectUri("http://192.168.1.10:5173/auth/callback")).toBe(false);
  });

  it("keeps exact native/production callbacks and rejects malformed paths", () => {
    expect(isValidRedirectUri("app.financepal.com://auth/callback?type=recovery")).toBe(true);
    expect(isValidRedirectUri("financepal://auth/callback")).toBe(true);
    expect(isValidRedirectUri("https://finance-pal.app/auth/callback")).toBe(true);
    expect(isValidRedirectUri("https://financepal-web.vercel.app/auth/callback")).toBe(true);
    expect(isValidRedirectUri("app.financepal.com://evil")).toBe(false);
    expect(isValidRedirectUri("https://finance-pal.app/auth/callback/../evil")).toBe(false);
    expect(isValidRedirectUri("javascript:alert(1)")).toBe(false);
  });
});
