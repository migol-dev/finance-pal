import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import {
  getPasswordResetRedirectUri,
  isValidRedirectUri,
} from "@/pages/login/auth-helpers";
import { PasswordResetPanel } from "@/pages/login/PasswordResetPanel";
import { LoginV2 } from "@/pages/LoginV2";

const mockResetPasswordForEmail = vi.fn();
const mockUpdateUser = vi.fn();
const mockAuditPasswordChanged = vi.fn();
const mockClearPasswordRecovery = vi.fn();
const mockSignOut = vi.fn();
const mockRefreshSession = vi.fn();

let mockAuthState = {
  session: null as unknown,
  user: null as unknown,
  loading: false,
  mfaRequired: false,
  isPasswordRecovery: false,
  signOut: mockSignOut,
  checkMfaStatus: vi.fn(async () => false),
  refreshSession: mockRefreshSession,
  clearPasswordRecovery: mockClearPasswordRecovery,
};

vi.mock("@/lib/supabase", () => ({
  isSupabaseEnabled: true,
  supabase: {
    auth: {
      resetPasswordForEmail: (...args: unknown[]) => mockResetPasswordForEmail(...args),
      updateUser: (...args: unknown[]) => mockUpdateUser(...args),
      mfa: { listFactors: vi.fn(async () => ({ data: { all: [] }, error: null })) },
    },
  },
}));

vi.mock("@/context/AuthContext", () => ({
  useAuth: () => mockAuthState,
}));

vi.mock("@/lib/audit-logger", () => ({
  audit: {
    passwordChanged: (...args: unknown[]) => mockAuditPasswordChanged(...args),
    login: vi.fn(),
    mfaVerified: vi.fn(),
  },
}));

vi.mock("@/lib/rate-limiter", () => ({
  getClientIdentifier: () => "test-client",
  rateLimiter: {
    checkLimit: vi.fn(async () => ({ allowed: true })),
  },
  checkHibpPwnedPassword: vi.fn(async () => ({ pwned: false, count: 0 })),
  validatePasswordStrength: vi.fn(() => ({ valid: true, errors: [] })),
}));

describe("F2.7 — Password Recovery Flow (F3-B)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockAuthState = {
      session: null,
      user: null,
      loading: false,
      mfaRequired: false,
      isPasswordRecovery: false,
      signOut: mockSignOut,
      checkMfaStatus: vi.fn(async () => false),
      refreshSession: mockRefreshSession,
      clearPasswordRecovery: mockClearPasswordRecovery,
    };
    mockResetPasswordForEmail.mockResolvedValue({ data: {}, error: null });
    mockUpdateUser.mockResolvedValue({
      data: { user: { id: "user-rec-1" } },
      error: null,
    });
    mockAuditPasswordChanged.mockResolvedValue(undefined);
  });

  it("getPasswordResetRedirectUri retorna URL /auth/callback?type=recovery aceptada por isValidRedirectUri", () => {
    const uri = getPasswordResetRedirectUri();
    expect(uri).toMatch(/\/auth\/callback\?type=recovery$/);
    expect(isValidRedirectUri(uri)).toBe(true);
    expect(isValidRedirectUri("app.financepal.com://auth/callback?type=recovery")).toBe(true);
  });

  it("PasswordResetPanel mode='request' envia correo sin enumerar existencia", async () => {
    render(
      <PasswordResetPanel
        mode="request"
        initialEmail="user@example.com"
        onBackToLogin={vi.fn()}
        onUpdateComplete={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /Enviar enlace de recuperación/i }));

    await waitFor(() => expect(mockResetPasswordForEmail).toHaveBeenCalledTimes(1));
    expect(mockResetPasswordForEmail).toHaveBeenCalledWith("user@example.com", {
      redirectTo: expect.stringMatching(/\/auth\/callback\?type=recovery$/),
    });
    expect(
      screen.getByText(/Si el correo está registrado, recibirás un enlace/i),
    ).toBeInTheDocument();
  });

  it("PasswordResetPanel mode='update' valida >= 12 caracteres, coincidencia y audita cambio", async () => {
    const onUpdateComplete = vi.fn();
    render(
      <PasswordResetPanel
        mode="update"
        onBackToLogin={vi.fn()}
        onUpdateComplete={onUpdateComplete}
      />,
    );

    const newInput = screen.getByLabelText(/^Nueva Contraseña/i);
    const confirmInput = screen.getByLabelText(/Confirmar Nueva Contraseña/i);

    fireEvent.change(newInput, { target: { value: "Corta12!" } });
    fireEvent.change(confirmInput, { target: { value: "Corta12!" } });
    fireEvent.click(screen.getByRole("button", { name: /Guardar nueva contraseña/i }));
    expect(screen.getByRole("alert")).toHaveTextContent(/al menos 12 caracteres/i);
    expect(mockUpdateUser).not.toHaveBeenCalled();

    fireEvent.change(newInput, { target: { value: "NuevaClaveSegura123!" } });
    fireEvent.change(confirmInput, { target: { value: "DiferenteClave123!" } });
    fireEvent.click(screen.getByRole("button", { name: /Guardar nueva contraseña/i }));
    expect(screen.getByRole("alert")).toHaveTextContent(/no coinciden/i);
    expect(mockUpdateUser).not.toHaveBeenCalled();

    fireEvent.change(confirmInput, { target: { value: "NuevaClaveSegura123!" } });
    fireEvent.click(screen.getByRole("button", { name: /Guardar nueva contraseña/i }));

    await waitFor(() => expect(mockUpdateUser).toHaveBeenCalledWith({ password: "NuevaClaveSegura123!" }));
    expect(mockAuditPasswordChanged).toHaveBeenCalledWith("user-rec-1", {
      flow: "recovery",
      peerSessionsRevoked: true,
    });
    expect(onUpdateComplete).toHaveBeenCalledTimes(1);
  });

  it("LoginV2 muestra enlace '¿Olvidaste tu contraseña?' y renderiza update cuando isPasswordRecovery es true", () => {
    const { rerender } = render(<LoginV2 />);

    const forgotBtn = screen.getByRole("button", { name: /¿Olvidaste tu contraseña\?/i });
    expect(forgotBtn).toBeInTheDocument();

    fireEvent.click(forgotBtn);
    expect(screen.getByText("Recuperar Contraseña")).toBeInTheDocument();

    mockAuthState = {
      ...mockAuthState,
      session: { user: { id: "user-rec-1" } },
      isPasswordRecovery: true,
    };
    rerender(<LoginV2 />);
    expect(screen.getByText("Nueva Contraseña")).toBeInTheDocument();
  });
});
