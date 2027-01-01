// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { getServerEnv, resetServerEnvCacheForTests } from '../_lib/env.js';
import { resetAnomalyBucketsForTests } from '../_lib/mcp/audit.js';
import {
  contributeGoalSchema,
  createAccountSchema,
  createTransactionSchema,
  recordDebtPaymentSchema,
  unwrapZodObjectSchema,
  updateAccountSchema,
  updateDebtPaymentSchema,
  updateTransactionSchema,
} from '../_lib/mcp/schemas.js';
import { registerDynamicClient, OAuthClientError } from '../_lib/oauth/clients.js';
import { signMcpAccessToken } from '../_lib/oauth/crypto.js';
import { MCP_ALL_SCOPES } from '../_lib/oauth/scopes.js';
import { setSupabaseAdminForTests, type SupabaseAdminClient } from '../_lib/supabase-admin.js';
import { handleMcpRequest } from '../mcp.js';
import { handleOAuthRequest } from '../oauth.js';

function createMinimalAdmin(): SupabaseAdminClient {
  return {
    async rest<T>() {
      return { data: [] as unknown as T, error: null, status: 200 };
    },
    async rpc<T>(fnName: string) {
      if (fnName === 'mcp_touch_and_assert_grant_active') {
        return { data: { active: true, inactivity_timeout_days: 7 } as T, error: null, status: 200 };
      }
      if (fnName === 'mcp_check_rate_limit') {
        return { data: { allowed: true, remaining: 50 } as T, error: null, status: 200 };
      }
      return { data: {} as T, error: null, status: 200 };
    },
    async verifySupabaseUserAccessToken() {
      return {
        id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
        email: 'user@example.com',
        aal: 'aal2' as const,
        hasVerifiedMfaFactor: false,
      };
    },
  };
}

describe('Zod 4 & MCP Schema Validation Compatibility', () => {
  beforeEach(() => {
    vi.stubEnv('SUPABASE_URL', 'https://example.supabase.co');
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'service-role-secret-value-at-least-24-chars');
    vi.stubEnv('SUPABASE_ANON_KEY', 'anon-key-value-at-least-24-characters');
    vi.stubEnv('MCP_JWT_SIGNING_KEY', '0123456789abcdef0123456789abcdef0123456789abcdef');
    vi.stubEnv('MCP_ISSUER', 'https://finance-pal.app');
    vi.stubEnv('MCP_RESOURCE_URL', 'https://finance-pal.app/mcp');
    resetServerEnvCacheForTests();
    resetAnomalyBucketsForTests();
    setSupabaseAdminForTests(createMinimalAdmin());
  });

  afterEach(() => {
    setSupabaseAdminForTests(null);
    vi.unstubAllEnvs();
    resetServerEnvCacheForTests();
  });

  it('unwraps refined MCP write schemas as ZodObject instances and rejects non-objects', () => {
    for (const schema of [
      createAccountSchema,
      updateAccountSchema,
      createTransactionSchema,
      updateTransactionSchema,
      recordDebtPaymentSchema,
      updateDebtPaymentSchema,
      contributeGoalSchema,
    ]) {
      const unwrapped = unwrapZodObjectSchema(schema);
      expect(unwrapped).toBeInstanceOf(z.ZodObject);
    }

    expect(() => unwrapZodObjectSchema(z.string())).toThrow('Expected underlying ZodObject schema');
  });

  it('emits full JSON Schema properties, required fields, and maxItems bounds in tools/list', async () => {
    const env = getServerEnv();
    const jwt = (
      await signMcpAccessToken(
        {
          sub: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
          grantId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
          clientId: 'fp_client_test',
          scopes: [...MCP_ALL_SCOPES],
          resource: env.mcpResource,
          aal: 'aal2',
        },
        env,
      )
    ).token;

    const res = await handleMcpRequest(
      new Request('https://finance-pal.app/mcp', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          Authorization: `Bearer ${jwt}`,
        },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }),
      }),
    );

    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      result: {
        tools: Array<{
          name: string;
          inputSchema: {
            type?: string;
            required?: string[];
            additionalProperties?: boolean;
            properties?: Record<string, { maxItems?: number }>;
          };
        }>;
      };
    };

    expect(body.result.tools).toHaveLength(33);

    const createAccount = body.result.tools.find((t) => t.name === 'create_account');
    expect(createAccount?.inputSchema.type).toBe('object');
    expect(createAccount?.inputSchema.required).toEqual(expect.arrayContaining(['name', 'type']));
    expect(createAccount?.inputSchema.additionalProperties).toBe(false);
    expect(createAccount?.inputSchema.properties?.denominations?.maxItems).toBe(50);

    const createTx = body.result.tools.find((t) => t.name === 'create_transaction');
    expect(createTx?.inputSchema.required).toEqual(expect.arrayContaining(['type', 'category', 'concept', 'amount']));

    const contributeGoal = body.result.tools.find((t) => t.name === 'contribute_goal');
    expect(contributeGoal?.inputSchema.required).toEqual(expect.arrayContaining(['goal_id', 'amount']));
  });

  it('enforces superRefine, refine, and array max bounds at runtime under Zod 4', () => {
    expect(
      contributeGoalSchema.safeParse({
        goal_id: '11111111-1111-4111-8111-111111111111',
        amount: 0,
      }).success,
    ).toBe(false);

    expect(
      createAccountSchema.safeParse({
        name: 'Efectivo gigante',
        type: 'cash',
        denominations: Array.from({ length: 51 }, () => ({ value: 100, count: 1 })),
      }).success,
    ).toBe(false);

    expect(
      createTransactionSchema.safeParse({
        type: 'expense',
        category: 'Servicios',
        concept: 'Pago tarjeta con payee',
        amount: 200,
        payment_method: 'card',
        external_payee: { name: 'Proveedor' },
      }).success,
    ).toBe(false);
  });

  it('rejects oversized scopes and grant_types arrays in OAuth schemas', async () => {
    const consentRes = await handleOAuthRequest(
      new Request('https://finance-pal.app/oauth/consent-decision', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer mock-supabase-jwt',
        },
        body: JSON.stringify({
          decision: 'approve',
          client_id: 'fp_client_test',
          redirect_uri: 'https://claude.ai/api/mcp/auth_callback',
          state: 'state_123456',
          code_challenge: 'a'.repeat(43),
          code_challenge_method: 'S256',
          read_only: true,
          scopes: Array.from({ length: 65 }, (_, i) => `mcp:read:scope_${i}`),
        }),
      }),
    );
    expect(consentRes.status).toBe(400);

    await expect(
      registerDynamicClient(
        {
          client_name: 'Oversized Client',
          redirect_uris: ['https://claude.ai/api/mcp/auth_callback'],
          grant_types: Array.from({ length: 17 }, () => 'authorization_code'),
        },
        '203.0.113.10',
        createMinimalAdmin(),
      ),
    ).rejects.toBeInstanceOf(OAuthClientError);
  });
});
