import { type ServerEnv } from '../env.js';
import { jsonResponse } from '../security.js';
import { type SupabaseAdminClient } from '../supabase-admin.js';
import { type OAuthClientRecord } from './clients.js';
import { signMcpAccessToken } from './crypto.js';
import {
  enforceReadOnlyScopes,
  filterValidMcpScopes,
  normalizeCanonicalResource,
} from './scopes.js';

export interface RotateRefreshRpcResult {
  status:
    | 'rotated'
    | 'grace_replay'
    | 'reuse_revoked'
    | 'not_found'
    | 'client_mismatch'
    | 'expired'
    | 'inactivity_expired'
    | 'grant_revoked_or_disabled';
  rotated_next_token_enc?: string | null;
  grant_id?: string;
  user_id?: string;
  client_id?: string;
  grant?: OAuthGrantRow;
}

export type McpInactivityTimeoutDays = 1 | 7 | 30;

export function normalizeInactivityTimeoutDays(
  value: unknown,
  fallback: McpInactivityTimeoutDays = 30,
): McpInactivityTimeoutDays {
  if (value === 1 || value === 7 || value === 30) return value;
  return fallback;
}

export interface OAuthGrantRow {
  id: string;
  user_id: string;
  client_id: string;
  client_name: string;
  scopes: string[];
  read_only: boolean;
  resource: string;
  aal2_verified_at: string | null;
  revoked_at: string | null;
  inactivity_timeout_days?: McpInactivityTimeoutDays;
  last_used_at?: string | null;
  created_at?: string;
}

export interface OAuthCodeRow {
  code_hash: string;
  grant_id: string;
  user_id: string;
  client_id: string;
  redirect_uri: string;
  scopes: string[];
  code_challenge: string;
  code_challenge_method: string;
  resource: string;
  expires_at: string;
  used_at: string | null;
}

export interface RefreshTokenRow {
  token_hash: string;
  grant_id: string;
  user_id: string;
  client_id: string;
  family_id: string;
  expires_at: string;
  used_at: string | null;
  revoked_at: string | null;
}

export function resolveRouteSegment(url: URL): string {
  const explicit = url.searchParams.get('route');
  if (explicit) return explicit.replace(/^\/+|\/+$/g, '');
  const match = url.pathname.match(/\/oauth\/(.+)$/);
  return match ? match[1].replace(/^\/+|\/+$/g, '') : '';
}

export function isResourceValid(rawResource: string | null | undefined, env: ServerEnv): boolean {
  if (!rawResource) return true;
  const normalized = normalizeCanonicalResource(rawResource, env.mcpResource);
  return normalized === env.mcpResource || normalized === env.mcpIssuer;
}

export function parseFormOrJsonBody(rawText: string, contentType: string | null): Record<string, unknown> {
  if (!rawText.trim()) return {};
  if (contentType && contentType.includes('application/x-www-form-urlencoded')) {
    const params = new URLSearchParams(rawText);
    const out: Record<string, unknown> = {};
    for (const [k, v] of params.entries()) {
      out[k] = v;
    }
    return out;
  }
  const parsed = JSON.parse(rawText) as unknown;
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('INVALID_BODY');
  }
  return parsed as Record<string, unknown>;
}

export function extractClientId(request: Request, body: Record<string, unknown>): string {
  if (typeof body.client_id === 'string' && body.client_id.trim()) {
    return body.client_id.trim();
  }
  const authHeader = request.headers.get('authorization');
  const basicMatch = authHeader?.match(/^Basic\s+([^\s]+)$/i);
  if (!basicMatch) return '';
  try {
    const decoded = Buffer.from(basicMatch[1], 'base64').toString('utf8');
    const sepIdx = decoded.indexOf(':');
    const rawId = sepIdx >= 0 ? decoded.slice(0, sepIdx) : decoded;
    try {
      return decodeURIComponent(rawId).trim();
    } catch {
      return rawId.trim();
    }
  } catch {
    return '';
  }
}

export async function issueGrantTokenResponse(
  grant: Pick<OAuthGrantRow, 'id' | 'user_id' | 'client_id' | 'scopes' | 'read_only' | 'resource' | 'aal2_verified_at'>,
  refreshToken: string,
  corsOrigin: string | null,
  env: ServerEnv,
): Promise<Response> {
  const effectiveScopes = enforceReadOnlyScopes(filterValidMcpScopes(grant.scopes), grant.read_only);
  const jwt = await signMcpAccessToken(
    {
      sub: grant.user_id,
      grantId: grant.id,
      clientId: grant.client_id,
      scopes: effectiveScopes,
      resource: grant.resource,
      aal: grant.aal2_verified_at ? 'aal2' : 'aal1',
    },
    env,
  );

  return jsonResponse(
    {
      access_token: jwt.token,
      token_type: 'Bearer',
      expires_in: jwt.expiresIn,
      refresh_token: refreshToken,
      scope: effectiveScopes.join(' '),
    },
    200,
    corsOrigin,
  );
}

export function isMissingRotationRpcError(error: { message?: string; code?: string } | null | undefined): boolean {
  if (!error) return false;
  if (error.code === 'PGRST202') return true;
  return /PGRST202|Could not find the function|schema cache/i.test(error.message ?? '');
}

export function isRedirectUriAuthorized(client: OAuthClientRecord, redirectUri: string): boolean {
  try {
    const parsed = new URL(redirectUri);
    const isLoopbackHttp =
      parsed.protocol === 'http:' &&
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1');
    if (parsed.protocol !== 'https:' && !isLoopbackHttp) {
      return false;
    }
    const normalizedInput = parsed.toString();
    return client.redirect_uris.some((allowed) => allowed === redirectUri || allowed === normalizedInput);
  } catch {
    return false;
  }
}

export async function isUserMcpEnabled(db: SupabaseAdminClient, userId: string): Promise<boolean> {
  const res = await db.rest<Array<{ mcp_enabled?: boolean }>>(
    `user_settings?user_id=eq.${encodeURIComponent(userId)}&select=mcp_enabled`,
  );
  const row = res.data?.[0];
  return row?.mcp_enabled !== false;
}

export async function revokeRefreshFamilyAndGrant(
  db: SupabaseAdminClient,
  familyId: string,
  grantId: string,
): Promise<void> {
  const nowIso = new Date().toISOString();
  await db.rest(
    `mcp_refresh_tokens?family_id=eq.${encodeURIComponent(familyId)}&revoked_at=is.null`,
    { method: 'PATCH', body: { revoked_at: nowIso } },
  );
  await db.rest(
    `mcp_oauth_grants?id=eq.${encodeURIComponent(grantId)}&revoked_at=is.null`,
    { method: 'PATCH', body: { revoked_at: nowIso, updated_at: nowIso } },
  );
}

export async function legacyRotateRefreshToken(
  db: SupabaseAdminClient,
  tokenHash: string,
  clientId: string,
  nextTokenHash: string,
  nextExpiresAt: string,
): Promise<RotateRefreshRpcResult> {
  const lookupRes = await db.rest<RefreshTokenRow[]>(`mcp_refresh_tokens?token_hash=eq.${tokenHash}&select=*`);
  const existing = lookupRes.data?.[0];
  if (!existing) return { status: 'not_found' };

  if (!clientId || existing.client_id !== clientId) {
    return {
      status: 'client_mismatch',
      grant_id: existing.grant_id,
      user_id: existing.user_id,
      client_id: existing.client_id,
    };
  }

  if (existing.used_at !== null || existing.revoked_at !== null) {
    await revokeRefreshFamilyAndGrant(db, existing.family_id, existing.grant_id);
    return {
      status: 'reuse_revoked',
      grant_id: existing.grant_id,
      user_id: existing.user_id,
      client_id: existing.client_id,
    };
  }

  if (new Date(existing.expires_at).getTime() <= Date.now()) {
    return {
      status: 'expired',
      grant_id: existing.grant_id,
      user_id: existing.user_id,
      client_id: existing.client_id,
    };
  }

  const nowIso = new Date().toISOString();
  const markUsedRes = await db.rest<RefreshTokenRow[]>(
    `mcp_refresh_tokens?token_hash=eq.${tokenHash}&used_at=is.null&revoked_at=is.null`,
    { method: 'PATCH', prefer: 'return=representation', body: { used_at: nowIso } },
  );
  if (!markUsedRes.data || markUsedRes.data.length === 0) {
    await revokeRefreshFamilyAndGrant(db, existing.family_id, existing.grant_id);
    return {
      status: 'reuse_revoked',
      grant_id: existing.grant_id,
      user_id: existing.user_id,
      client_id: existing.client_id,
    };
  }

  const grantRes = await db.rest<OAuthGrantRow[]>(
    `mcp_oauth_grants?id=eq.${encodeURIComponent(existing.grant_id)}&revoked_at=is.null&select=*`,
  );
  const grant = grantRes.data?.[0];
  if (!grant || !(await isUserMcpEnabled(db, grant.user_id))) {
    return {
      status: 'grant_revoked_or_disabled',
      grant_id: existing.grant_id,
      user_id: existing.user_id,
      client_id: existing.client_id,
    };
  }

  await db.rest('mcp_refresh_tokens', {
    method: 'POST',
    body: {
      token_hash: nextTokenHash,
      grant_id: grant.id,
      user_id: grant.user_id,
      client_id: grant.client_id,
      family_id: existing.family_id,
      parent_token_hash: tokenHash,
      expires_at: nextExpiresAt,
    },
  });

  return { status: 'rotated', grant };
}
