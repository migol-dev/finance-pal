import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";

const authMocks = vi.hoisted(() => ({
  updateUser: vi.fn(),
  resetPasswordForEmail: vi.fn(),
  signOut: vi.fn(),
  checkHibpPwnedPassword: vi.fn(),
  validatePasswordStrength: vi.fn(),
  auditPasswordChanged: vi.fn(),
  deleteSessions: vi.fn(),
}));

vi.mock("@/lib/supabase", () => ({
  isSupabaseEnabled: true,
  supabase: {
    auth: {
      updateUser: authMocks.updateUser,
      resetPasswordForEmail: authMocks.resetPasswordForEmail,
      signOut: authMocks.signOut,
      mfa: { listFactors: vi.fn(async () => ({ data: { all: [] }, error: null })) },
    },
    from: () => ({
      delete: () => ({
        eq: () => ({
          neq: authMocks.deleteSessions,
        }),
      }),
    }),
  },
}));

vi.mock("@/lib/rate-limiter", () => ({
  getClientIdentifier: () => "test-client",
  rateLimiter: { checkLimit: vi.fn(async () => ({ allowed: true })) },
  checkHibpPwnedPassword: authMocks.checkHibpPwnedPassword,
  validatePasswordStrength: authMocks.validatePasswordStrength,
}));

vi.mock("@/lib/audit-logger", () => ({
  audit: {
    passwordChanged: authMocks.auditPasswordChanged,
    login: vi.fn(),
    mfaVerified: vi.fn(),
  },
}));

import { PasswordResetPanel } from "@/pages/login/PasswordResetPanel";
import { isRedirectUriAuthorized, legacyRotateRefreshToken } from "../../api/_lib/oauth/helpers";

type OAuthClientRecord = Parameters<typeof isRedirectUriAuthorized>[0];
type SupabaseAdminClient = Parameters<typeof legacyRotateRefreshToken>[0];

const ROOT = path.resolve(__dirname, "../..");

describe("CP-S04 — Password revocation, Realtime takeover, Edge CORS & OAuth hardening", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    localStorage.setItem("finance-pal-device-id", "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa");
    authMocks.checkHibpPwnedPassword.mockResolvedValue({ pwned: false, count: 0 });
    authMocks.validatePasswordStrength.mockReturnValue({ valid: true });
    authMocks.updateUser.mockResolvedValue({ data: { user: { id: "user-1" } }, error: null });
    authMocks.signOut.mockResolvedValue({ error: null });
    authMocks.deleteSessions.mockResolvedValue({ error: null });
    authMocks.auditPasswordChanged.mockResolvedValue(undefined);
    authMocks.resetPasswordForEmail.mockResolvedValue({ data: {}, error: null });
  });

  it("enforces validatePasswordStrength + HIBP and revokes peer sessions on recovery update (SEC-M01-02)", async () => {
    const onComplete = vi.fn();
    authMocks.validatePasswordStrength.mockReturnValueOnce({
      valid: false,
      message: "Debe incluir mayúsculas y números",
    });

    render(<PasswordResetPanel mode="update" onBackToLogin={vi.fn()} onUpdateComplete={onComplete} />);
    fireEvent.change(screen.getByLabelText(/^Nueva Contraseña/i), { target: { value: "abcdefghijkl" } });
    fireEvent.change(screen.getByLabelText(/^Confirmar Nueva Contraseña/i), { target: { value: "abcdefghijkl" } });
    fireEvent.click(screen.getByRole("button", { name: /Guardar nueva contraseña/i }));

    expect(await screen.findByText(/mayúsculas y números/i)).toBeInTheDocument();
    expect(authMocks.updateUser).not.toHaveBeenCalled();

    // Now valid password, pwned by HIBP
    authMocks.checkHibpPwnedPassword.mockResolvedValueOnce({ pwned: true, message: "Contraseña filtrada" });
    fireEvent.change(screen.getByLabelText(/^Nueva Contraseña/i), { target: { value: "StrongPass123!" } });
    fireEvent.change(screen.getByLabelText(/^Confirmar Nueva Contraseña/i), { target: { value: "StrongPass123!" } });
    fireEvent.click(screen.getByRole("button", { name: /Guardar nueva contraseña/i }));

    expect(await screen.findByText(/Contraseña filtrada/i)).toBeInTheDocument();
    expect(authMocks.updateUser).not.toHaveBeenCalled();

    // Valid strong password -> updates, revokes peer sessions & audits
    fireEvent.click(screen.getByRole("button", { name: /Guardar nueva contraseña/i }));
    await waitFor(() => expect(onComplete).toHaveBeenCalled());
    expect(authMocks.signOut).toHaveBeenCalledWith({ scope: "others" });
    expect(authMocks.deleteSessions).toHaveBeenCalledWith("device_id", "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa");
    expect(authMocks.auditPasswordChanged).toHaveBeenCalledWith("user-1", {
      flow: "recovery",
      peerSessionsRevoked: true,
    });
  });

  it("surfaces network/5xx errors in sendRecoveryRequest instead of fake success (LOG-M01-06)", async () => {
    authMocks.resetPasswordForEmail.mockResolvedValueOnce({
      error: { message: "Failed to fetch", status: 503 },
    });

    render(
      <PasswordResetPanel
        mode="request"
        initialEmail="user@example.com"
        onBackToLogin={vi.fn()}
        onUpdateComplete={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: /Enviar enlace de recuperación/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(/No se pudo conectar/i);
  });

  it("keeps Realtime channel alive across sessionState changes and validates takeover_ready (FUNC-M01-01, SEC-M01-05)", () => {
    const src = readFileSync(path.join(ROOT, "src/hooks/useSessionManager.ts"), "utf8");
    expect(src).not.toMatch(/\[\s*loading,\s*session\?\.user\?\.id,\s*sessionState/);
    expect(src).toContain("sessionStateRef.current !== 'takingOver'");
    expect(src).toContain("payload.sourceDeviceId !== otherDeviceRef.current.id");
    expect(src).not.toContain("const checkOtherSessions");
  });

  it("removes wildcard CORS fallback, endpoint leak and stale route in send-reminders (SEC-M05-02)", () => {
    const src = readFileSync(path.join(ROOT, "supabase/functions/send-reminders/index.ts"), "utf8");
    expect(src).not.toMatch(/Deno\.env\.get\("ALLOWED_ORIGIN"\)\s*\|\|\s*"\*"/);
    expect(src).not.toContain("${sub.endpoint}");
    expect(src).not.toContain("/ajustes?seccion=fijos");
    expect(src).toContain('url: "/fijos"');
  });

  it("hardens OAuth redirect scheme check and empty clientId check in legacyRotateRefreshToken (FUNC-M05-04)", async () => {
    const client = {
      redirect_uris: [
        "https://app.example.com/callback",
        "http://127.0.0.1:5173/callback",
        "javascript:alert(1)",
        "http://evil.example.com/callback",
      ],
    } as OAuthClientRecord;

    expect(isRedirectUriAuthorized(client, "https://app.example.com/callback")).toBe(true);
    expect(isRedirectUriAuthorized(client, "http://127.0.0.1:5173/callback")).toBe(true);
    expect(isRedirectUriAuthorized(client, "javascript:alert(1)")).toBe(false);
    expect(isRedirectUriAuthorized(client, "http://evil.example.com/callback")).toBe(false);

    const mockDb = {
      rest: vi.fn(async () => ({
        data: [{ client_id: "client-real", grant_id: "g1", user_id: "u1" }],
      })),
    } as unknown as SupabaseAdminClient;

    const res = await legacyRotateRefreshToken(mockDb, "hash", "", "next", "2099-01-01T00:00:00Z");
    expect(res.status).toBe("client_mismatch");
  });
});
