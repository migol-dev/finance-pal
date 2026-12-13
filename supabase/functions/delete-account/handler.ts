export const REQUIRED_CONFIRMATION = 'ELIMINAR MI CUENTA';
export const MAX_REAUTH_AGE_SECONDS = 600;

const DEFAULT_ALLOWED_ORIGINS = new Set<string>([
  'https://financepal-web.vercel.app',
  'https://finance-pal.app',
  'https://www.finance-pal.app',
  'https://localhost',
  'capacitor://localhost',
]);

export const CORE_USER_TABLES = [
  'debt_payments',
  'transactions',
  'goals',
  'goal_folders',
  'fixed_items',
  'budgets',
  'debts',
  'accounts',
  'push_subscriptions',
  'user_sessions',
  'user_settings',
] as const;

export const OPTIONAL_MCP_TABLES = [
  'mcp_delete_confirmations',
  'mcp_idempotency_keys',
  'mcp_audit_log',
  'mcp_refresh_tokens',
  'mcp_oauth_codes',
  'mcp_oauth_grants',
] as const;

export interface JwtClaims {
  sub?: string;
  aal?: string;
  iat?: number;
}

export interface AuthFactorLike {
  status?: string;
}

export interface AuthUserLike {
  id: string;
  email?: string;
  factors?: AuthFactorLike[];
}

export interface StorageItemLike {
  name: string;
  id?: string | null;
}

export interface StorageBucketClient {
  list: (
    path: string,
    options?: { limit?: number; offset?: number },
  ) => Promise<{ data: StorageItemLike[] | null; error: { message: string } | null }>;
  remove: (paths: string[]) => Promise<{ error: { message: string } | null }>;
}

export interface DeleteAccountAdminClient {
  auth: {
    admin: {
      deleteUser: (userId: string) => Promise<{ error: { message: string } | null }>;
    };
    mfa?: {
      listFactors: (params: {
        userId: string;
      }) => Promise<{ data: { factors?: AuthFactorLike[] } | null; error: { message: string } | null }>;
    };
  };
  from: (table: string) => {
    delete: () => {
      eq: (column: string, value: string) => Promise<{ error: { code?: string; message: string } | null }>;
    };
  };
  storage: {
    from: (bucket: string) => StorageBucketClient;
  };
}

export interface DeleteAccountAuthClient {
  auth: {
    getUser: (jwt: string) => Promise<{ data: { user: AuthUserLike | null }; error: { message: string } | null }>;
    signInWithPassword: (creds: {
      email: string;
      password: string;
    }) => Promise<{ data: { user: AuthUserLike | null }; error: { message: string } | null }>;
  };
}

export interface DeleteAccountEnv {
  allowedOriginsRaw?: string;
  nowSeconds?: () => number;
}

export interface DeleteAccountDeps {
  authClient: DeleteAccountAuthClient;
  adminClient: DeleteAccountAdminClient;
  env?: DeleteAccountEnv;
}

function isLocalhostHttp(origin: string): boolean {
  try {
    const url = new URL(origin);
    const host = url.hostname.toLowerCase();
    return (
      (url.protocol === 'http:' || url.protocol === 'https:') &&
      (host === 'localhost' || host === '127.0.0.1' || host === '::1' || host === '[::1]')
    );
  } catch {
    return false;
  }
}

export function resolveCorsOrigin(originHeader: string | null, allowedOriginsRaw?: string): string | null {
  if (!originHeader) return null;
  let normalized: string;
  try {
    normalized = new URL(originHeader).origin;
  } catch {
    return null;
  }

  if (DEFAULT_ALLOWED_ORIGINS.has(normalized) || isLocalhostHttp(normalized)) {
    return normalized;
  }

  if (allowedOriginsRaw) {
    const extra = allowedOriginsRaw
      .split(',')
      .map((entry) => entry.trim())
      .filter((entry) => entry.length > 0 && entry !== '*');
    if (extra.includes(normalized)) {
      return normalized;
    }
  }

  return null;
}

function buildCorsHeaders(corsOrigin: string | null): Record<string, string> {
  const base: Record<string, string> = {
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': 'no-store',
  };
  if (!corsOrigin) return base;
  return {
    ...base,
    'Access-Control-Allow-Origin': corsOrigin,
    Vary: 'Origin',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  };
}

function jsonResponse(
  status: number,
  body: Record<string, unknown>,
  corsOrigin: string | null,
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...buildCorsHeaders(corsOrigin),
      'Content-Type': 'application/json',
    },
  });
}

export function decodeJwtClaims(token: string): JwtClaims | null {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  try {
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
    const json = atob(padded);
    const parsed = JSON.parse(json) as unknown;
    return parsed && typeof parsed === 'object' ? (parsed as JwtClaims) : null;
  } catch {
    return null;
  }
}

async function listAllUserReceiptPaths(bucket: StorageBucketClient, userId: string): Promise<string[]> {
  const paths: string[] = [];
  const queue: string[] = [userId];

  while (queue.length > 0) {
    const prefix = queue.shift()!;
    let offset = 0;
    const limit = 100;

    while (true) {
      const { data, error } = await bucket.list(prefix, { limit, offset });
      if (error) {
        throw new Error(`Storage list failed for ${prefix}: ${error.message}`);
      }
      const items = data ?? [];
      for (const item of items) {
        const fullPath = `${prefix}/${item.name}`;
        // Supabase Storage returns folders with id == null
        if (item.id === null || item.id === undefined) {
          queue.push(fullPath);
        } else {
          paths.push(fullPath);
        }
      }
      if (items.length < limit) break;
      offset += limit;
    }
  }

  return paths;
}

function isMissingTableError(error: { code?: string; message: string }): boolean {
  const code = error.code ?? '';
  return code === '42P01' || code === 'PGRST205' || /does not exist|schema cache/i.test(error.message);
}

async function hasVerifiedMfaFactor(
  adminClient: DeleteAccountAdminClient,
  user: AuthUserLike,
): Promise<boolean> {
  if (Array.isArray(user.factors) && user.factors.some((f) => f.status === 'verified')) {
    return true;
  }
  if (adminClient.auth.mfa?.listFactors) {
    const { data, error } = await adminClient.auth.mfa.listFactors({ userId: user.id });
    if (!error && Array.isArray(data?.factors)) {
      return data.factors.some((f) => f.status === 'verified');
    }
  }
  return false;
}

export async function handleDeleteAccountRequest(
  req: Request,
  deps: DeleteAccountDeps,
): Promise<Response> {
  const originHeader = req.headers.get('origin');
  const corsOrigin = resolveCorsOrigin(originHeader, deps.env?.allowedOriginsRaw);

  if (originHeader && !corsOrigin) {
    return jsonResponse(403, { error: 'Origin not allowed', code: 'ORIGIN_FORBIDDEN' }, null);
  }

  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: buildCorsHeaders(corsOrigin) });
  }

  if (req.method !== 'POST') {
    return jsonResponse(405, { error: 'Method not allowed', code: 'METHOD_NOT_ALLOWED' }, corsOrigin);
  }

  const authHeader = req.headers.get('authorization') ?? '';
  const match = /^Bearer\s+(.+)$/i.exec(authHeader.trim());
  const token = match?.[1]?.trim();
  if (!token) {
    return jsonResponse(401, { error: 'Authorization Bearer token requerido.', code: 'UNAUTHORIZED' }, corsOrigin);
  }

  let body: { confirmation?: unknown; password?: unknown } = {};
  try {
    const parsed = (await req.json()) as unknown;
    if (parsed && typeof parsed === 'object') {
      body = parsed as { confirmation?: unknown; password?: unknown };
    }
  } catch {
    return jsonResponse(400, { error: 'Cuerpo JSON inválido.', code: 'INVALID_BODY' }, corsOrigin);
  }

  if (body.confirmation !== REQUIRED_CONFIRMATION) {
    return jsonResponse(400, { error: 'La frase de confirmación no coincide.', code: 'INVALID_CONFIRMATION' }, corsOrigin);
  }

  const { data: userData, error: userError } = await deps.authClient.auth.getUser(token);
  const user = userData?.user;
  if (userError || !user) {
    return jsonResponse(401, { error: 'Sesión inválida o expirada.', code: 'INVALID_SESSION' }, corsOrigin);
  }

  const claims = decodeJwtClaims(token);
  const mfaRequired = await hasVerifiedMfaFactor(deps.adminClient, user);
  if (mfaRequired && claims?.aal !== 'aal2') {
    return jsonResponse(
      403,
      { error: 'Se requiere verificación 2FA activa (AAL2) para eliminar la cuenta.', code: 'MFA_AAL2_REQUIRED' },
      corsOrigin,
    );
  }

  const password = typeof body.password === 'string' ? body.password : '';
  const nowSec = deps.env?.nowSeconds ? deps.env.nowSeconds() : Math.floor(Date.now() / 1000);
  const sessionAgeSec = typeof claims?.iat === 'number' ? nowSec - claims.iat : Number.POSITIVE_INFINITY;

  if (password.length > 0) {
    if (!user.email) {
      return jsonResponse(400, { error: 'La cuenta no tiene correo asociado para validar contraseña.', code: 'REAUTH_FAILED' }, corsOrigin);
    }
    const { data: reauthData, error: reauthError } = await deps.authClient.auth.signInWithPassword({
      email: user.email,
      password,
    });
    if (reauthError || !reauthData?.user || reauthData.user.id !== user.id) {
      return jsonResponse(401, { error: 'Contraseña incorrecta.', code: 'REAUTH_FAILED' }, corsOrigin);
    }
  } else if (sessionAgeSec < 0 || sessionAgeSec > MAX_REAUTH_AGE_SECONDS) {
    return jsonResponse(
      401,
      {
        error: 'Por seguridad, ingresa tu contraseña actual o vuelve a iniciar sesión hace menos de 10 minutos.',
        code: 'REAUTH_REQUIRED',
      },
      corsOrigin,
    );
  }

  try {
    const receiptBucket = deps.adminClient.storage.from('receipts');
    const receiptPaths = await listAllUserReceiptPaths(receiptBucket, user.id);
    if (receiptPaths.length > 0) {
      const { error: removeError } = await receiptBucket.remove(receiptPaths);
      if (removeError) {
        return jsonResponse(
          500,
          { error: 'No se pudieron eliminar los comprobantes en almacenamiento.', code: 'STORAGE_DELETE_FAILED' },
          corsOrigin,
        );
      }
    }

    for (const table of CORE_USER_TABLES) {
      const { error } = await deps.adminClient.from(table).delete().eq('user_id', user.id);
      if (error) {
        return jsonResponse(
          500,
          { error: `No se pudieron eliminar los datos de ${table}.`, code: 'DB_DELETE_FAILED' },
          corsOrigin,
        );
      }
    }

    for (const table of OPTIONAL_MCP_TABLES) {
      const { error } = await deps.adminClient.from(table).delete().eq('user_id', user.id);
      if (error && !isMissingTableError(error)) {
        return jsonResponse(
          500,
          { error: `No se pudieron eliminar los registros de ${table}.`, code: 'MCP_DELETE_FAILED' },
          corsOrigin,
        );
      }
    }

    const { error: deleteUserError } = await deps.adminClient.auth.admin.deleteUser(user.id);
    if (deleteUserError) {
      return jsonResponse(
        500,
        { error: 'No se pudo eliminar el usuario en Auth.', code: 'AUTH_DELETE_FAILED' },
        corsOrigin,
      );
    }

    return jsonResponse(200, { success: true, deletedUserId: user.id }, corsOrigin);
  } catch {
    return jsonResponse(
      500,
      { error: 'Error interno al eliminar la cuenta.', code: 'INTERNAL_ERROR' },
      corsOrigin,
    );
  }
}
