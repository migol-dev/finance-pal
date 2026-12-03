import { createCipheriv, createDecipheriv, createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { SignJWT, jwtVerify } from 'jose';
import type { ServerEnv } from '../env.js';
import { filterValidMcpScopes, type McpScope } from './scopes.js';

const PKCE_VERIFIER_RE = /^[A-Za-z0-9\-._~]{43,128}$/;
const GRACE_KEY_DOMAIN = 'fp-mcp-refresh-grace-v1:';
const GRACE_TOKEN_PREFIX = 'v1.';

export interface McpTokenPayload {
  sub: string;
  grantId: string;
  clientId: string;
  scopes: McpScope[];
  resource: string;
  aal: 'aal1' | 'aal2';
}

export function sha256Hex(input: string): string {
  return createHash('sha256').update(input, 'utf8').digest('hex');
}

export function sha256Base64Url(input: string): string {
  return createHash('sha256').update(input, 'utf8').digest('base64url');
}

export function generateOpaqueToken(bytes = 32): string {
  return randomBytes(bytes).toString('base64url');
}

function getGraceEncryptionKey(secret: string): Buffer {
  return createHash('sha256').update(`${GRACE_KEY_DOMAIN}${secret}`, 'utf8').digest();
}

/**
 * Encrypts a newly rotated refresh token for short-lived (<= 120s) concurrent replay
 * tolerance using AES-256-GCM with domain-separated key derivation.
 */
export function encryptGraceRefreshToken(rawToken: string, secret: string): string {
  const key = getGraceEncryptionKey(secret);
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(rawToken, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${GRACE_TOKEN_PREFIX}${iv.toString('base64url')}.${tag.toString('base64url')}.${encrypted.toString('base64url')}`;
}

/**
 * Decrypts a short-lived grace refresh token produced by `encryptGraceRefreshToken`.
 * Returns null if missing, malformed, or tampered.
 */
export function decryptGraceRefreshToken(encoded: string | null | undefined, secret: string): string | null {
  if (!encoded || !encoded.startsWith(GRACE_TOKEN_PREFIX)) {
    return null;
  }
  const parts = encoded.slice(GRACE_TOKEN_PREFIX.length).split('.');
  if (parts.length !== 3) {
    return null;
  }
  try {
    const [ivB64, tagB64, dataB64] = parts;
    const iv = Buffer.from(ivB64, 'base64url');
    const tag = Buffer.from(tagB64, 'base64url');
    const data = Buffer.from(dataB64, 'base64url');
    if (iv.length !== 12 || tag.length !== 16 || data.length === 0) {
      return null;
    }
    const key = getGraceEncryptionKey(secret);
    const decipher = createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
  } catch {
    return null;
  }
}

export function verifyPkceS256(codeVerifier: string, expectedChallenge: string): boolean {
  if (!PKCE_VERIFIER_RE.test(codeVerifier) || !expectedChallenge) {
    return false;
  }
  const computed = sha256Base64Url(codeVerifier);
  const a = Buffer.from(computed, 'utf8');
  const b = Buffer.from(expectedChallenge, 'utf8');
  if (a.length !== b.length) {
    return false;
  }
  return timingSafeEqual(a, b);
}

function getSigningKey(secret: string): Uint8Array {
  return new TextEncoder().encode(secret);
}

export async function signMcpAccessToken(
  payload: McpTokenPayload,
  env: Pick<ServerEnv, 'mcpIssuer' | 'mcpJwtSecret'>,
  ttlSeconds = 3600,
): Promise<{ token: string; expiresIn: number }> {
  const token = await new SignJWT({
    grant_id: payload.grantId,
    client_id: payload.clientId,
    scope: payload.scopes.join(' '),
    aal: payload.aal,
  })
    .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
    .setIssuer(env.mcpIssuer)
    .setSubject(payload.sub)
    .setAudience(payload.resource)
    .setIssuedAt()
    .setExpirationTime(`${ttlSeconds}s`)
    .setJti(generateOpaqueToken(12))
    .sign(getSigningKey(env.mcpJwtSecret));

  return { token, expiresIn: ttlSeconds };
}

export async function verifyMcpAccessToken(
  token: string,
  env: Pick<ServerEnv, 'mcpIssuer' | 'mcpResource' | 'mcpJwtSecret'>,
): Promise<McpTokenPayload> {
  const { payload } = await jwtVerify(token, getSigningKey(env.mcpJwtSecret), {
    issuer: env.mcpIssuer,
    audience: env.mcpResource,
    algorithms: ['HS256'],
  });

  const sub = typeof payload.sub === 'string' ? payload.sub : '';
  const grantId = typeof payload.grant_id === 'string' ? payload.grant_id : '';
  const clientId = typeof payload.client_id === 'string' ? payload.client_id : '';
  const rawScope = typeof payload.scope === 'string' ? payload.scope : '';
  const aal = payload.aal === 'aal2' ? 'aal2' : 'aal1';

  if (!sub || !grantId || !clientId) {
    throw new Error('INVALID_TOKEN_CLAIMS');
  }

  return {
    sub,
    grantId,
    clientId,
    scopes: filterValidMcpScopes(rawScope.split(/\s+/).filter(Boolean)),
    resource: env.mcpResource,
    aal,
  };
}
