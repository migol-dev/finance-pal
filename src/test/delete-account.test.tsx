import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import {
  CORE_USER_TABLES,
  OPTIONAL_MCP_TABLES,
  REQUIRED_CONFIRMATION,
  handleDeleteAccountRequest,
} from "../../supabase/functions/delete-account/handler";
import { DeleteAccountDialog } from "@/pages/ajustes/secciones/DeleteAccountDialog";

const mockInvoke = vi.fn();
const mockGetSession = vi.fn();
const mockSignOut = vi.fn();
const mockPurgeAllEncryptedStorage = vi.fn();
const mockClearAuditLogs = vi.fn();
const mockAuditAccountDeleted = vi.fn();
const mockResetAll = vi.fn();
const mockClearQueue = vi.fn();
const mockQueryClear = vi.fn();

vi.mock("@/lib/supabase", () => ({
  isSupabaseEnabled: true,
  supabase: {
    auth: {
      getSession: () => mockGetSession(),
      signOut: (...args: unknown[]) => mockSignOut(...args),
    },
    functions: {
      invoke: (...args: unknown[]) => mockInvoke(...args),
    },
  },
}));

vi.mock("@/lib/encrypted-storage", () => ({
  isEncryptionAvailable: () => false,
  saveEncryptedState: vi.fn(),
  loadEncryptedState: vi.fn(),
  clearEncryptedState: vi.fn(),
  purgeAllEncryptedStorage: (...args: unknown[]) => mockPurgeAllEncryptedStorage(...args),
}));

vi.mock("@/lib/audit-logger", () => ({
  clearAuditLogs: () => mockClearAuditLogs(),
  audit: {
    accountDeleted: (...args: unknown[]) => mockAuditAccountDeleted(...args),
  },
}));

vi.mock("@/lib/queryClient", () => ({
  queryClient: {
    clear: () => mockQueryClear(),
  },
}));

vi.mock("@/store/finance-store", () => ({
  useFinance: {
    getState: () => ({ resetAll: mockResetAll }),
  },
}));

vi.mock("@/store/sync-store", () => ({
  useSyncStore: {
    getState: () => ({ clearQueue: mockClearQueue }),
  },
}));

function makeFakeJwt(claims: Record<string, unknown>): string {
  const encode = (obj: Record<string, unknown>) =>
    btoa(JSON.stringify(obj)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  return `${encode({ alg: "HS256", typ: "JWT" })}.${encode(claims)}.sig`;
}

function createHandlerDeps(overrides?: {
  factors?: Array<{ status: string }>;
  reauthError?: { message: string } | null;
  receiptItems?: Array<{ name: string; id: string | null }>;
  tableError?: Record<string, { code?: string; message: string }>;
}) {
  const deletedTables: string[] = [];
  const removedPaths: string[][] = [];
  const deletedUsers: string[] = [];

  const authClient = {
    auth: {
      getUser: vi.fn(async () => ({
        data: {
          user: {
            id: "user-123",
            email: "user@example.com",
            factors: overrides?.factors ?? [],
          },
        },
        error: null,
      })),
      signInWithPassword: vi.fn(async () => ({
        data: { user: overrides?.reauthError ? null : { id: "user-123" } },
        error: overrides?.reauthError ?? null,
      })),
    },
  };

  const adminClient = {
    auth: {
      admin: {
        deleteUser: vi.fn(async (uid: string) => {
          deletedUsers.push(uid);
          return { error: null };
        }),
      },
      mfa: {
        listFactors: vi.fn(async () => ({
          data: { factors: overrides?.factors ?? [] },
          error: null,
        })),
      },
    },
    from: vi.fn((table: string) => ({
      delete: () => ({
        eq: vi.fn(async () => {
          deletedTables.push(table);
          return { error: overrides?.tableError?.[table] ?? null };
        }),
      }),
    })),
    storage: {
      from: vi.fn(() => ({
        list: vi.fn(async () => ({
          data: overrides?.receiptItems ?? [{ name: "tx1.jpg", id: "obj-1" }],
          error: null,
        })),
        remove: vi.fn(async (paths: string[]) => {
          removedPaths.push(paths);
          return { error: null };
        }),
      })),
    },
  };

  return { authClient, adminClient, deletedTables, removedPaths, deletedUsers };
}

describe("F2.3 — Delete Account handler & dialog", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetSession.mockResolvedValue({
      data: {
        session: {
          access_token: "token-abc",
          user: { id: "user-123", email: "user@example.com" },
        },
      },
      error: null,
    });
    mockSignOut.mockResolvedValue({ error: null });
    mockPurgeAllEncryptedStorage.mockResolvedValue(undefined);
    mockClearAuditLogs.mockResolvedValue(undefined);
    mockAuditAccountDeleted.mockResolvedValue(undefined);
    mockInvoke.mockResolvedValue({
      data: { success: true, deletedUserId: "user-123" },
      error: null,
    });
  });

  it("rechaza origenes no permitidos y no usa wildcard '*'", async () => {
    const deps = createHandlerDeps();
    const res = await handleDeleteAccountRequest(
      new Request("https://edge.test/delete-account", {
        method: "OPTIONS",
        headers: { Origin: "https://evil.example.com" },
      }),
      deps,
    );
    expect(res.status).toBe(403);
    expect(res.headers.get("Access-Control-Allow-Origin")).not.toBe("*");
  });

  it("exige frase de confirmacion exacta y aal2 cuando usuario tiene MFA verificado", async () => {
    const deps = createHandlerDeps({ factors: [{ status: "verified" }] });
    const jwtAal1 = makeFakeJwt({ sub: "user-123", aal: "aal1", iat: 1000 });

    const wrongPhrase = await handleDeleteAccountRequest(
      new Request("https://edge.test/delete-account", {
        method: "POST",
        headers: {
          Origin: "https://finance-pal.app",
          Authorization: `Bearer ${jwtAal1}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ confirmation: "borrar", password: "secret" }),
      }),
      { ...deps, env: { nowSeconds: () => 1100 } },
    );
    expect(wrongPhrase.status).toBe(400);

    const aal1Res = await handleDeleteAccountRequest(
      new Request("https://edge.test/delete-account", {
        method: "POST",
        headers: {
          Origin: "https://finance-pal.app",
          Authorization: `Bearer ${jwtAal1}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ confirmation: REQUIRED_CONFIRMATION, password: "secret" }),
      }),
      { ...deps, env: { nowSeconds: () => 1100 } },
    );
    expect(aal1Res.status).toBe(403);
    expect(deps.deletedUsers).toHaveLength(0);
  });

  it("exige contraseña o sesion reciente (<= 10 min) y elimina storage, tablas y auth user", async () => {
    const deps = createHandlerDeps();
    const staleJwt = makeFakeJwt({ sub: "user-123", aal: "aal1", iat: 100 });

    const staleRes = await handleDeleteAccountRequest(
      new Request("https://edge.test/delete-account", {
        method: "POST",
        headers: {
          Origin: "https://finance-pal.app",
          Authorization: `Bearer ${staleJwt}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ confirmation: REQUIRED_CONFIRMATION }),
      }),
      { ...deps, env: { nowSeconds: () => 2000 } },
    );
    expect(staleRes.status).toBe(401);

    const freshJwt = makeFakeJwt({ sub: "user-123", aal: "aal1", iat: 1950 });
    const okRes = await handleDeleteAccountRequest(
      new Request("https://edge.test/delete-account", {
        method: "POST",
        headers: {
          Origin: "https://finance-pal.app",
          Authorization: `Bearer ${freshJwt}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ confirmation: REQUIRED_CONFIRMATION }),
      }),
      { ...deps, env: { nowSeconds: () => 2000 } },
    );

    expect(okRes.status).toBe(200);
    expect(okRes.headers.get("Access-Control-Allow-Origin")).toBe("https://finance-pal.app");
    expect(deps.removedPaths[0]).toEqual(["user-123/tx1.jpg"]);
    expect(deps.deletedTables).toEqual([...CORE_USER_TABLES, ...OPTIONAL_MCP_TABLES]);
    expect(deps.deletedUsers).toEqual(["user-123"]);
  });

  it("DeleteAccountDialog invoca delete-account y ejecuta purga local al confirmar", async () => {
    const onDeleted = vi.fn();
    render(
      <DeleteAccountDialog
        open={true}
        onOpenChange={vi.fn()}
        userEmail="user@example.com"
        onDeleted={onDeleted}
      />,
    );

    const confirmBtn = screen.getByRole("button", { name: /Confirmar eliminación/i });
    expect(confirmBtn).toBeDisabled();

    fireEvent.change(screen.getByLabelText(/Escribe/i), {
      target: { value: REQUIRED_CONFIRMATION },
    });
    fireEvent.change(screen.getByLabelText(/Contraseña actual/i), {
      target: { value: "MiClave123!" },
    });

    expect(confirmBtn).not.toBeDisabled();
    fireEvent.click(confirmBtn);

    await waitFor(() => expect(onDeleted).toHaveBeenCalledTimes(1));

    expect(mockAuditAccountDeleted).toHaveBeenCalledWith("user-123", {
      reauthMethod: "password",
    });
    expect(mockInvoke).toHaveBeenCalledWith("delete-account", {
      body: { confirmation: REQUIRED_CONFIRMATION, password: "MiClave123!" },
    });
    expect(mockResetAll).toHaveBeenCalledTimes(1);
    expect(mockClearQueue).toHaveBeenCalledTimes(1);
    expect(mockPurgeAllEncryptedStorage).toHaveBeenCalledWith("user-123");
    expect(mockClearAuditLogs).toHaveBeenCalledTimes(1);
    expect(mockQueryClear).toHaveBeenCalledTimes(1);
    expect(mockSignOut).toHaveBeenCalledWith({ scope: "local" });
  });
});
