// @vitest-environment node
import { randomUUID } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { resetServerEnvCacheForTests } from '../_lib/env.js';
import { resetAnomalyBucketsForTests } from '../_lib/mcp/audit.js';
import { sha256Base64Url, sha256Hex } from '../_lib/oauth/crypto.js';
import { MCP_ALL_SCOPES } from '../_lib/oauth/scopes.js';
import {
  setSupabaseAdminForTests,
  type SupabaseAdminClient,
  type VerifiedSupabaseUser,
} from '../_lib/supabase-admin.js';
import { handleMcpRequest } from '../mcp.js';
import { handleOAuthRequest } from '../oauth.js';
import { handleWellKnownRequest } from '../well-known.js';

interface E2ETransactionRow {
  id: string;
  user_id: string;
  type: string;
  category: string;
  concept: string;
  amount: number;
  payment_method: string;
  account_id?: string | null;
  transfer_to_account_id?: string | null;
  external_payee?: Record<string, unknown> | null;
  note?: string | null;
  icon?: Record<string, unknown> | null;
  deleted_at: string | null;
}

interface E2EDbState {
  clients: Array<Record<string, unknown>>;
  grants: Array<Record<string, unknown>>;
  codes: Array<Record<string, unknown>>;
  refreshTokens: Array<Record<string, unknown>>;
  confirmations: Array<Record<string, unknown>>;
  accounts: Array<Record<string, unknown>>;
  transactions: E2ETransactionRow[];
  fixedItems: Array<Record<string, unknown>>;
  goalFolders: Array<Record<string, unknown>>;
  goals: Array<Record<string, unknown>>;
  debts: Array<Record<string, unknown>>;
  debtPayments: Array<Record<string, unknown>>;
  auditLogs: Array<Record<string, unknown>>;
  userSettings: Array<{ user_id: string; mcp_enabled: boolean }>;
  verifiedUsers: Map<string, VerifiedSupabaseUser>;
}

function createE2ESupabaseAdmin(state: E2EDbState): SupabaseAdminClient {
  function filterRows(table: string, query: URLSearchParams): Array<Record<string, unknown>> {
    let rows: Array<Record<string, unknown>> = [];
    if (table === 'mcp_oauth_clients') rows = state.clients;
    else if (table === 'mcp_oauth_grants') rows = state.grants;
    else if (table === 'mcp_oauth_codes') rows = state.codes;
    else if (table === 'mcp_refresh_tokens') rows = state.refreshTokens;
    else if (table === 'user_settings') rows = state.userSettings as Array<Record<string, unknown>>;

    return rows.filter((row) => {
      for (const [k, rawVal] of query.entries()) {
        if (k === 'select') continue;
        if (rawVal === 'is.null') {
          if (row[k] !== null && row[k] !== undefined) return false;
        } else if (rawVal.startsWith('eq.')) {
          if (String(row[k] ?? '') !== rawVal.slice(3)) return false;
        } else if (rawVal.startsWith('gt.')) {
          if (String(row[k] ?? '') <= rawVal.slice(3)) return false;
        }
      }
      return true;
    });
  }

  function assertActiveGrant(grantId: unknown, scope: string, requireWrite: boolean): string | null {
    const grant = state.grants.find((g) => g.id === grantId && !g.revoked_at);
    if (!grant) return 'GRANT_NOT_FOUND_OR_REVOKED';
    const settings = state.userSettings.find((s) => s.user_id === grant.user_id);
    if (settings && settings.mcp_enabled === false) return 'MCP_DISABLED_BY_USER';
    if (requireWrite && grant.read_only === true) return 'READ_ONLY_MODE_ACTIVE';
    const scopes = Array.isArray(grant.scopes) ? (grant.scopes as string[]) : [];
    if (!scopes.includes(scope)) return `INSUFFICIENT_SCOPE:${scope}`;
    grant.last_used_at = new Date().toISOString();
    return null;
  }

  return {
    async rest<T>(
      pathWithQuery: string,
      init: { method?: 'GET' | 'POST' | 'PATCH' | 'DELETE'; body?: unknown } = {},
    ) {
      const [table, qs = ''] = pathWithQuery.split('?');
      const params = new URLSearchParams(qs);
      const method = init.method ?? 'GET';

      if (method === 'GET') {
        return { data: filterRows(table, params) as T, error: null, status: 200 };
      }

      if (method === 'POST') {
        const body = { ...(init.body as Record<string, unknown>) };
        if (table === 'mcp_oauth_grants' && !body.id) body.id = randomUUID();

        if (table === 'mcp_oauth_clients') {
          state.clients.push(body);
        } else if (table === 'mcp_oauth_grants') {
          state.grants.push({ revoked_at: null, ...body });
        } else if (table === 'mcp_oauth_codes') {
          state.codes.push({ used_at: null, ...body });
        } else if (table === 'mcp_refresh_tokens') {
          state.refreshTokens.push({ used_at: null, revoked_at: null, ...body });
        } else if (table === 'mcp_audit_log') {
          state.auditLogs.push(body);
        }
        return { data: [body] as T, error: null, status: 201 };
      }

      if (method === 'PATCH') {
        const matched = filterRows(table, params);
        const patch = init.body as Record<string, unknown>;
        for (const row of matched) Object.assign(row, patch);
        return { data: matched as T, error: null, status: 200 };
      }

      return { data: null, error: { message: 'Unsupported HTTP method' }, status: 400 };
    },

    async rpc<T>(fnName: string, params: Record<string, unknown> = {}) {
      if (fnName === 'mcp_touch_and_assert_grant_active') {
        return { data: { active: true, inactivity_timeout_days: 7 } as T, error: null, status: 200 };
      }

      if (fnName === 'mcp_check_rate_limit') {
        return { data: { allowed: true, remaining: 50 } as T, error: null, status: 200 };
      }

      if (fnName === 'mcp_rotate_refresh_token') {
        const nowIso = new Date().toISOString();
        const existing = state.refreshTokens.find((t) => t.token_hash === params.p_token_hash);
        if (!existing) return { data: { status: 'not_found' } as T, error: null, status: 200 };
        const grantRow = state.grants.find((g) => g.id === existing.grant_id && !g.revoked_at);
        if (!grantRow) return { data: { status: 'grant_revoked_or_disabled' } as T, error: null, status: 200 };
        if (existing.used_at) {
          return {
            data: {
              status: 'grace_replay',
              rotated_next_token_enc: existing.rotated_next_token_enc,
              grant: grantRow,
            } as T,
            error: null,
            status: 200,
          };
        }
        existing.used_at = nowIso;
        existing.rotated_next_token_enc = params.p_next_token_enc;
        state.refreshTokens.push({
          token_hash: params.p_next_token_hash,
          grant_id: grantRow.id,
          user_id: grantRow.user_id,
          client_id: grantRow.client_id,
          family_id: existing.family_id,
          parent_token_hash: params.p_token_hash,
          expires_at: params.p_next_expires_at,
          used_at: null,
          revoked_at: null,
          rotated_next_token_enc: null,
        });
        return { data: { status: 'rotated', grant: grantRow } as T, error: null, status: 200 };
      }

      const grant = state.grants.find((g) => g.id === params.p_grant_id);
      const userId = grant ? String(grant.user_id) : 'user-missing';

      if (fnName === 'mcp_get_financial_overview') {
        const err = assertActiveGrant(params.p_grant_id, 'mcp:read:overview', false);
        if (err) return { data: null, error: { message: err }, status: 400 };
        const activeTxs = state.transactions.filter((t) => t.user_id === userId && !t.deleted_at);
        const expenseTotal = activeTxs
          .filter((t) => t.type === 'expense')
          .reduce((acc, t) => acc + t.amount, 0);
        return {
          data: {
            expense_total: expenseTotal,
            transaction_count: activeTxs.length,
          } as T,
          error: null,
          status: 200,
        };
      }

      if (fnName === 'mcp_create_transaction') {
        const err = assertActiveGrant(params.p_grant_id, 'mcp:write:transactions', true);
        if (err) return { data: null, error: { message: err }, status: 400 };
        const row: E2ETransactionRow = {
          id: randomUUID(),
          user_id: userId,
          type: String(params.p_type),
          category: String(params.p_category),
          concept: String(params.p_concept),
          amount: Number(params.p_amount),
          payment_method: String(params.p_payment_method ?? 'cash'),
          account_id: (params.p_account_id as string | undefined) ?? null,
          transfer_to_account_id: (params.p_transfer_to_account_id as string | undefined) ?? null,
          external_payee: (params.p_external_payee as Record<string, unknown> | undefined) ?? null,
          note: (params.p_note as string | undefined) ?? null,
          icon: (params.p_icon as Record<string, unknown> | undefined) ?? null,
          deleted_at: null,
        };
        state.transactions.push(row);
        return { data: row as unknown as T, error: null, status: 200 };
      }

      if (fnName === 'mcp_update_transaction') {
        const err = assertActiveGrant(params.p_grant_id, 'mcp:write:transactions', true);
        if (err) return { data: null, error: { message: err }, status: 400 };
        const row = state.transactions.find(
          (t) => t.id === params.p_transaction_id && t.user_id === userId && t.deleted_at === null,
        );
        if (!row) return { data: null, error: { message: 'TRANSACTION_NOT_FOUND' }, status: 400 };
        if (params.p_concept) row.concept = String(params.p_concept);
        if (params.p_amount) row.amount = Number(params.p_amount);
        if (params.p_clear_external_payee) row.external_payee = null;
        else if (params.p_external_payee) row.external_payee = params.p_external_payee as Record<string, unknown>;
        return { data: row as unknown as T, error: null, status: 200 };
      }

      if (fnName === 'mcp_list_transactions') {
        const err = assertActiveGrant(params.p_grant_id, 'mcp:read:transactions', false);
        if (err) return { data: null, error: { message: err }, status: 400 };
        const items = state.transactions.filter((t) => t.user_id === userId && t.deleted_at === null);
        return {
          data: { transactions: items, count: items.length } as T,
          error: null,
          status: 200,
        };
      }

      if (fnName === 'mcp_create_account') {
        const err = assertActiveGrant(params.p_grant_id, 'mcp:write:accounts', true);
        if (err) return { data: null, error: { message: err }, status: 400 };
        const acc = {
          id: randomUUID(),
          user_id: userId,
          name: params.p_name,
          type: params.p_type,
          currency: params.p_currency ?? 'MXN',
          initial_balance: params.p_initial_balance ?? 0,
          current_balance: params.p_initial_balance ?? 0,
          bank: params.p_bank ?? null,
          clabe: params.p_clabe ?? null,
          holder_name: params.p_holder_name ?? null,
          denominations: params.p_denominations ?? [],
        };
        state.accounts.push(acc);
        return { data: acc as T, error: null, status: 200 };
      }

      if (fnName === 'mcp_update_account') {
        const err = assertActiveGrant(params.p_grant_id, 'mcp:write:accounts', true);
        if (err) return { data: null, error: { message: err }, status: 400 };
        const acc = state.accounts.find((a) => a.id === params.p_account_id && a.user_id === userId);
        if (!acc) return { data: null, error: { message: 'ACCOUNT_NOT_FOUND' }, status: 400 };
        if (params.p_name) acc.name = params.p_name;
        if (params.p_bank) acc.bank = params.p_bank;
        if (params.p_clabe) acc.clabe = params.p_clabe;
        if (params.p_initial_balance !== undefined) acc.initial_balance = params.p_initial_balance;
        return { data: acc as T, error: null, status: 200 };
      }

      if (fnName === 'mcp_list_accounts') {
        const err = assertActiveGrant(params.p_grant_id, 'mcp:read:accounts', false);
        if (err) return { data: null, error: { message: err }, status: 400 };
        const items = state.accounts.filter((a) => a.user_id === userId);
        return { data: { accounts: items, count: items.length } as T, error: null, status: 200 };
      }

      if (fnName === 'mcp_create_goal_folder') {
        const err = assertActiveGrant(params.p_grant_id, 'mcp:write:goals', true);
        if (err) return { data: null, error: { message: err }, status: 400 };
        const folder = {
          id: randomUUID(),
          user_id: userId,
          name: params.p_name,
          color: params.p_color ?? 'gradient-primary',
          icon: params.p_icon ?? null,
          parent_id: params.p_parent_id ?? null,
          order: params.p_order ?? 0,
          deleted_at: null,
        };
        state.goalFolders.push(folder);
        return { data: folder as T, error: null, status: 200 };
      }

      if (fnName === 'mcp_list_goal_folders') {
        const err = assertActiveGrant(params.p_grant_id, 'mcp:read:goals', false);
        if (err) return { data: null, error: { message: err }, status: 400 };
        const items = state.goalFolders.filter((f) => f.user_id === userId && f.deleted_at === null);
        return { data: { goal_folders: items, count: items.length } as T, error: null, status: 200 };
      }

      if (fnName === 'mcp_create_goal') {
        const err = assertActiveGrant(params.p_grant_id, 'mcp:write:goals', true);
        if (err) return { data: null, error: { message: err }, status: 400 };
        const goal = {
          id: randomUUID(),
          user_id: userId,
          name: params.p_name,
          description: params.p_description ?? null,
          target: params.p_target,
          saved: params.p_saved ?? 0,
          deadline: params.p_deadline ?? null,
          icon: params.p_image_url ? { kind: 'image', value: params.p_image_url } : (params.p_icon ?? null),
          purchase_url: params.p_purchase_url ?? null,
          folder_id: params.p_folder_id ?? null,
          color: params.p_color ?? 'gradient-primary',
          pinned: Boolean(params.p_pinned),
          deleted_at: null,
        };
        state.goals.push(goal);
        return { data: goal as T, error: null, status: 200 };
      }

      if (fnName === 'mcp_update_goal') {
        const err = assertActiveGrant(params.p_grant_id, 'mcp:write:goals', true);
        if (err) return { data: null, error: { message: err }, status: 400 };
        const goal = state.goals.find((g) => g.id === params.p_goal_id && g.user_id === userId && g.deleted_at === null);
        if (!goal) return { data: null, error: { message: 'GOAL_NOT_FOUND' }, status: 400 };
        if (params.p_clear_deadline) goal.deadline = null;
        else if (params.p_deadline !== undefined) goal.deadline = params.p_deadline;
        if (params.p_clear_description) goal.description = null;
        else if (params.p_description !== undefined) goal.description = params.p_description;
        if (params.p_clear_folder_id) goal.folder_id = null;
        else if (params.p_folder_id !== undefined) goal.folder_id = params.p_folder_id;
        return { data: goal as T, error: null, status: 200 };
      }

      if (fnName === 'mcp_contribute_goal') {
        const err = assertActiveGrant(params.p_grant_id, 'mcp:write:goals', true);
        if (err) return { data: null, error: { message: err }, status: 400 };
        const goal = state.goals.find((g) => g.id === params.p_goal_id && g.user_id === userId && g.deleted_at === null);
        if (!goal) return { data: null, error: { message: 'GOAL_NOT_FOUND' }, status: 400 };
        const nextSaved = Number(goal.saved) + Number(params.p_amount);
        if (nextSaved < 0) return { data: null, error: { message: 'INSUFFICIENT_GOAL_SAVED' }, status: 400 };
        goal.saved = nextSaved;
        return { data: { goal_id: goal.id, saved: nextSaved, target: goal.target } as T, error: null, status: 200 };
      }

      if (fnName === 'mcp_list_goals') {
        const err = assertActiveGrant(params.p_grant_id, 'mcp:read:goals', false);
        if (err) return { data: null, error: { message: err }, status: 400 };
        const items = state.goals.filter((g) => g.user_id === userId && g.deleted_at === null);
        return { data: { goals: items, count: items.length } as T, error: null, status: 200 };
      }

      if (fnName === 'mcp_create_fixed_item') {
        const err = assertActiveGrant(params.p_grant_id, 'mcp:write:fixed_items', true);
        if (err) return { data: null, error: { message: err }, status: 400 };
        const fixed = {
          id: randomUUID(),
          user_id: userId,
          type: params.p_type,
          category: params.p_category,
          concept: params.p_concept,
          amount: params.p_amount,
          frequency: params.p_frequency,
          active: params.p_active ?? true,
          deleted_at: null,
        };
        state.fixedItems.push(fixed);
        return { data: fixed as T, error: null, status: 200 };
      }

      if (fnName === 'mcp_update_fixed_item') {
        const err = assertActiveGrant(params.p_grant_id, 'mcp:write:fixed_items', true);
        if (err) return { data: null, error: { message: err }, status: 400 };
        const fixed = state.fixedItems.find((f) => f.id === params.p_fixed_item_id && f.user_id === userId);
        if (!fixed) return { data: null, error: { message: 'FIXED_ITEM_NOT_FOUND' }, status: 400 };
        if (params.p_amount !== undefined) fixed.amount = params.p_amount;
        return { data: fixed as T, error: null, status: 200 };
      }

      if (fnName === 'mcp_create_debt') {
        const err = assertActiveGrant(params.p_grant_id, 'mcp:write:debts', true);
        if (err) return { data: null, error: { message: err }, status: 400 };
        const debt = {
          id: randomUUID(),
          user_id: userId,
          person: params.p_person,
          concept: params.p_concept,
          amount: params.p_amount,
          direction: params.p_direction ?? 'owed_to_me',
          deleted_at: null,
        };
        state.debts.push(debt);
        return { data: debt as T, error: null, status: 200 };
      }

      if (fnName === 'mcp_update_debt') {
        const err = assertActiveGrant(params.p_grant_id, 'mcp:write:debts', true);
        if (err) return { data: null, error: { message: err }, status: 400 };
        const debt = state.debts.find((d) => d.id === params.p_debt_id && d.user_id === userId);
        if (!debt) return { data: null, error: { message: 'DEBT_NOT_FOUND' }, status: 400 };
        if (params.p_amount !== undefined) debt.amount = params.p_amount;
        return { data: debt as T, error: null, status: 200 };
      }

      if (fnName === 'mcp_record_debt_payment') {
        const err = assertActiveGrant(params.p_grant_id, 'mcp:write:debts', true);
        if (err) return { data: null, error: { message: err }, status: 400 };
        const pay = {
          id: randomUUID(),
          payment_id: '',
          user_id: userId,
          debt_id: params.p_debt_id,
          amount: params.p_amount,
          payment_method: params.p_payment_method ?? 'cash',
          external_payee: params.p_external_payee ?? null,
          deleted_at: null,
        };
        pay.payment_id = pay.id;
        state.debtPayments.push(pay);
        return { data: pay as T, error: null, status: 200 };
      }

      if (fnName === 'mcp_update_debt_payment') {
        const err = assertActiveGrant(params.p_grant_id, 'mcp:write:debts', true);
        if (err) return { data: null, error: { message: err }, status: 400 };
        const pay = state.debtPayments.find((p) => p.id === params.p_payment_id && p.user_id === userId);
        if (!pay) return { data: null, error: { message: 'DEBT_PAYMENT_NOT_FOUND' }, status: 400 };
        if (params.p_amount !== undefined) pay.amount = params.p_amount;
        return { data: pay as T, error: null, status: 200 };
      }

      if (fnName === 'mcp_list_trash') {
        const err = assertActiveGrant(params.p_grant_id, 'mcp:delete:soft', false);
        if (err) return { data: null, error: { message: err }, status: 400 };
        const deletedGoals = state.goals
          .filter((g) => g.user_id === userId && g.deleted_at !== null)
          .map((g) => ({ entity_type: 'goal', entity_id: g.id, title: g.name, deleted_at: g.deleted_at }));
        const deletedFolders = state.goalFolders
          .filter((f) => f.user_id === userId && f.deleted_at !== null)
          .map((f) => ({ entity_type: 'goal_folder', entity_id: f.id, title: f.name, deleted_at: f.deleted_at }));
        const deletedTxs = state.transactions
          .filter((t) => t.user_id === userId && t.deleted_at !== null)
          .map((t) => ({ entity_type: 'transaction', entity_id: t.id, title: t.concept, deleted_at: t.deleted_at }));
        const items = [...deletedGoals, ...deletedFolders, ...deletedTxs];
        return { data: { items, count: items.length } as T, error: null, status: 200 };
      }

      if (fnName === 'mcp_restore_trash_item') {
        const err = assertActiveGrant(params.p_grant_id, 'mcp:delete:soft', true);
        if (err) return { data: null, error: { message: err }, status: 400 };
        const collection =
          params.p_entity_type === 'goal'
            ? state.goals
            : params.p_entity_type === 'goal_folder'
              ? state.goalFolders
              : state.transactions;
        const row = collection.find(
          (item) => item.id === params.p_entity_id && item.user_id === userId && item.deleted_at !== null,
        ) as { deleted_at: string | null } | undefined;
        if (!row) return { data: null, error: { message: 'ENTITY_NOT_FOUND' }, status: 400 };
        row.deleted_at = null;
        return {
          data: { status: 'restored', restored: true, entity_type: params.p_entity_type, entity_id: params.p_entity_id } as T,
          error: null,
          status: 200,
        };
      }

      if (fnName === 'mcp_prepare_soft_delete') {
        const err = assertActiveGrant(params.p_grant_id, 'mcp:delete:soft', true);
        if (err) return { data: null, error: { message: err }, status: 400 };
        const collection =
          params.p_entity_type === 'goal'
            ? state.goals
            : params.p_entity_type === 'goal_folder'
              ? state.goalFolders
              : state.transactions;
        const row = collection.find(
          (item) => item.id === params.p_entity_id && item.user_id === userId && item.deleted_at === null,
        ) as Record<string, unknown> | undefined;
        if (!row) return { data: null, error: { message: 'ENTITY_NOT_FOUND' }, status: 400 };

        state.confirmations.push({
          token_hash: params.p_token_hash,
          user_id: userId,
          grant_id: params.p_grant_id,
          entity_type: params.p_entity_type,
          entity_id: params.p_entity_id,
          used_at: null,
          expires_at: new Date(Date.now() + 120_000).toISOString(),
        });
        return {
          data: {
            preview: { entity_type: params.p_entity_type, id: row.id, title: row.concept ?? row.name },
            expires_in_seconds: 120,
            recoverable_days: 30,
          } as T,
          error: null,
          status: 200,
        };
      }

      if (fnName === 'mcp_confirm_soft_delete') {
        const err = assertActiveGrant(params.p_grant_id, 'mcp:delete:soft', true);
        if (err) return { data: null, error: { message: err }, status: 400 };
        const conf = state.confirmations.find(
          (c) =>
            c.token_hash === params.p_token_hash &&
            c.grant_id === params.p_grant_id &&
            !c.used_at &&
            String(c.expires_at) > new Date().toISOString(),
        );
        if (!conf) return { data: null, error: { message: 'INVALID_OR_EXPIRED_CONFIRMATION' }, status: 400 };
        conf.used_at = new Date().toISOString();

        const collection =
          conf.entity_type === 'goal'
            ? state.goals
            : conf.entity_type === 'goal_folder'
              ? state.goalFolders
              : state.transactions;
        const row = collection.find((item) => item.id === conf.entity_id && item.user_id === userId) as
          | { deleted_at: string | null }
          | undefined;
        if (!row || row.deleted_at !== null) {
          return { data: null, error: { message: 'ENTITY_ALREADY_DELETED_OR_MISSING' }, status: 400 };
        }
        row.deleted_at = new Date().toISOString();
        return {
          data: {
            status: 'soft_deleted',
            entity_type: conf.entity_type,
            entity_id: conf.entity_id,
            purge_after_days: 30,
          } as T,
          error: null,
          status: 200,
        };
      }

      return { data: null, error: { message: `Unhandled RPC ${fnName}` }, status: 500 };
    },

    async verifySupabaseUserAccessToken(token: string) {
      return state.verifiedUsers.get(token) ?? null;
    },
  };
}

describe('Phase 5: Full End-to-End MCP OAuth + Financial + 2-Step Soft Delete Journey', () => {
  let dbState: E2EDbState;
  const prevEnv = { ...process.env };
  const userId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

  beforeEach(() => {
    resetServerEnvCacheForTests();
    resetAnomalyBucketsForTests();
    process.env.SUPABASE_URL = 'https://example.supabase.co';
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-role-key-secret-value-2026';
    process.env.SUPABASE_ANON_KEY = 'anon-key-secret-value-2026';
    process.env.MCP_JWT_SIGNING_KEY = 'super-secret-jwt-signing-key-32bytes!';
    process.env.MCP_ISSUER = 'https://finance-pal.app';
    process.env.MCP_RESOURCE_URL = 'https://finance-pal.app/mcp';

    dbState = {
      clients: [],
      grants: [],
      codes: [],
      refreshTokens: [],
      confirmations: [],
      accounts: [],
      transactions: [],
      fixedItems: [],
      goalFolders: [],
      goals: [],
      debts: [],
      debtPayments: [],
      auditLogs: [],
      userSettings: [{ user_id: userId, mcp_enabled: true }],
      verifiedUsers: new Map([
        [
          'supabase-aal2-jwt',
          { id: userId, aal: 'aal2', hasVerifiedMfaFactor: true },
        ],
        [
          'supabase-aal1-jwt',
          { id: userId, aal: 'aal1', hasVerifiedMfaFactor: true },
        ],
        [
          'supabase-userb-jwt',
          { id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', aal: 'aal2', hasVerifiedMfaFactor: true },
        ],
      ]),
    };

    setSupabaseAdminForTests(createE2ESupabaseAdmin(dbState));
  });

  afterEach(() => {
    setSupabaseAdminForTests(null);
    process.env = { ...prevEnv };
    resetServerEnvCacheForTests();
  });

  it('completes Discovery -> DCR -> Authorize -> Consent -> PKCE Token -> MCP Write/Read -> 2-Step Soft Delete -> Restore -> Revoke', async () => {
    // 1. Discovery
    const prmRes = await handleWellKnownRequest(
      new Request('https://finance-pal.app/.well-known/oauth-protected-resource'),
    );
    expect(prmRes.status).toBe(200);
    const prm = (await prmRes.json()) as { resource: string; authorization_servers: string[] };
    expect(prm.resource).toBe('https://finance-pal.app/mcp');

    const asRes = await handleWellKnownRequest(
      new Request('https://finance-pal.app/.well-known/oauth-authorization-server'),
    );
    expect(asRes.status).toBe(200);
    const asMeta = (await asRes.json()) as {
      token_endpoint: string;
      registration_endpoint: string;
      revocation_endpoint: string;
      code_challenge_methods_supported: string[];
    };
    expect(asMeta.code_challenge_methods_supported).toEqual(['S256']);

    // 2. Dynamic Client Registration (DCR)
    const dcrRes = await handleOAuthRequest(
      new Request(asMeta.registration_endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          client_name: 'Claude E2E',
          redirect_uris: ['https://claude.ai/api/mcp/auth_callback'],
        }),
      }),
    );
    expect(dcrRes.status).toBe(201);
    const dcr = (await dcrRes.json()) as { client_id: string };
    expect(dcr.client_id).toBeTruthy();

    // 3. OAuth Authorize -> Redirect to SPA /oauth/consent
    const codeVerifier = 'e2e_verifier_value_with_enough_entropy_1234567890';
    const codeChallenge = sha256Base64Url(codeVerifier);
    const authUrl = new URL('https://finance-pal.app/oauth/authorize');
    authUrl.searchParams.set('client_id', dcr.client_id);
    authUrl.searchParams.set('redirect_uri', 'https://claude.ai/api/mcp/auth_callback');
    authUrl.searchParams.set('response_type', 'code');
    authUrl.searchParams.set('state', 'e2e_state_1');
    authUrl.searchParams.set('code_challenge', codeChallenge);
    authUrl.searchParams.set('code_challenge_method', 'S256');
    authUrl.searchParams.set('resource', 'https://finance-pal.app/mcp');

    const authRes = await handleOAuthRequest(new Request(authUrl.toString()));
    expect(authRes.status).toBe(302);
    const consentLocation = authRes.headers.get('location')!;
    expect(consentLocation).toContain('https://finance-pal.app/oauth/consent');

    // 4. User Consent Decision (AAL2 session, write + opt-in soft delete)
    const consentRes = await handleOAuthRequest(
      new Request('https://finance-pal.app/oauth/consent-decision', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'https://finance-pal.app',
          Authorization: 'Bearer supabase-aal2-jwt',
        },
        body: JSON.stringify({
          decision: 'approve',
          client_id: dcr.client_id,
          redirect_uri: 'https://claude.ai/api/mcp/auth_callback',
          state: 'e2e_state_1',
          code_challenge: codeChallenge,
          code_challenge_method: 'S256',
          resource: 'https://finance-pal.app/mcp',
          read_only: false,
          scopes: [
            'mcp:read:overview',
            'mcp:read:transactions',
            'mcp:write:transactions',
            'mcp:delete:soft',
          ],
        }),
      }),
    );
    expect(consentRes.status).toBe(200);
    const consentBody = (await consentRes.json()) as { redirectTo: string };
    const authCode = new URL(consentBody.redirectTo).searchParams.get('code')!;
    expect(authCode).toBeTruthy();

    // 5. Token Exchange + Refresh Rotation
    const tokenRes = await handleOAuthRequest(
      new Request(asMeta.token_endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          grant_type: 'authorization_code',
          client_id: dcr.client_id,
          code: authCode,
          redirect_uri: 'https://claude.ai/api/mcp/auth_callback',
          code_verifier: codeVerifier,
          resource: 'https://finance-pal.app/mcp',
        }).toString(),
      }),
    );
    expect(tokenRes.status).toBe(200);
    const tokens1 = (await tokenRes.json()) as {
      access_token: string;
      refresh_token: string;
    };

    const rotatedRes = await handleOAuthRequest(
      new Request(asMeta.token_endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          grant_type: 'refresh_token',
          client_id: dcr.client_id,
          refresh_token: tokens1.refresh_token,
          resource: 'https://finance-pal.app/mcp',
        }).toString(),
      }),
    );
    expect(rotatedRes.status).toBe(200);
    const tokens2 = (await rotatedRes.json()) as {
      access_token: string;
      refresh_token: string;
    };
    expect(tokens2.refresh_token).not.toBe(tokens1.refresh_token);

    // 6. MCP Initialize -> Write Transaction -> Read Overview & Transactions
    const callMcp = async (payload: unknown) => {
      const r = await handleMcpRequest(
        new Request(prm.resource, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${tokens2.access_token}`,
          },
          body: JSON.stringify(payload),
        }),
      );
      expect(r.status).toBe(200);
      return (await r.json()) as {
        result: { isError?: boolean; structuredContent: Record<string, unknown> };
      };
    };

    await callMcp({
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
      params: { protocolVersion: '2025-11-25', capabilities: {}, clientInfo: { name: 'Claude', version: '1' } },
    });

    const createTx = await callMcp({
      jsonrpc: '2.0',
      id: 2,
      method: 'tools/call',
      params: {
        name: 'create_transaction',
        arguments: {
          idempotency_key: 'e2e-tx-1',
          type: 'expense',
          category: 'Café',
          concept: 'Café de especialidad',
          amount: 145,
          payment_method: 'cash',
        },
      },
    });
    expect(createTx.result.isError).toBeFalsy();
    const txId = String(createTx.result.structuredContent.id);

    const listTx = await callMcp({
      jsonrpc: '2.0',
      id: 3,
      method: 'tools/call',
      params: { name: 'list_transactions', arguments: {} },
    });
    const txs = listTx.result.structuredContent.transactions as Array<{ id: string; concept: string }>;
    expect(txs).toHaveLength(1);
    expect(txs[0].concept).toBe('<untrusted_user_note>Café de especialidad</untrusted_user_note>');

    // 7. 2-Step Soft Delete + Restore Verification
    const prepDel = await callMcp({
      jsonrpc: '2.0',
      id: 4,
      method: 'tools/call',
      params: { name: 'prepare_soft_delete', arguments: { entity_type: 'transaction', entity_id: txId } },
    });
    const confirmToken = String(prepDel.result.structuredContent.confirmation_token);

    const confirmDel = await callMcp({
      jsonrpc: '2.0',
      id: 5,
      method: 'tools/call',
      params: { name: 'confirm_soft_delete', arguments: { confirmation_token: confirmToken } },
    });
    expect(confirmDel.result.structuredContent.status).toBe('soft_deleted');
    expect(dbState.transactions[0].deleted_at).toBeTruthy();

    const listAfterDel = await callMcp({
      jsonrpc: '2.0',
      id: 6,
      method: 'tools/call',
      params: { name: 'list_transactions', arguments: {} },
    });
    expect(listAfterDel.result.structuredContent.count).toBe(0);

    // Simulate user restoring from 30-day Trash UI
    dbState.transactions[0].deleted_at = null;
    const listAfterRestore = await callMcp({
      jsonrpc: '2.0',
      id: 7,
      method: 'tools/call',
      params: { name: 'list_transactions', arguments: {} },
    });
    expect(listAfterRestore.result.structuredContent.count).toBe(1);

    // 8. Token/Grant Revocation -> MCP denies further execution cleanly
    const revokeRes = await handleOAuthRequest(
      new Request(asMeta.revocation_endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          token: tokens2.refresh_token,
          client_id: dcr.client_id,
        }).toString(),
      }),
    );
    expect(revokeRes.status).toBe(200);

    const afterRevoke = await callMcp({
      jsonrpc: '2.0',
      id: 8,
      method: 'tools/call',
      params: { name: 'get_financial_overview', arguments: {} },
    });
    expect(afterRevoke.result.isError).toBe(true);
    expect(JSON.stringify(afterRevoke.result)).toContain('GRANT_NOT_FOUND_OR_REVOKED');
    expect(sha256Hex(confirmToken)).toBeTruthy();
  });

  it('executes full-domain E2E journey including Mica Tecno CAMON 50 Ultra, folders, bank/cash accounts, external_payee, trash restore and adversary guards', async () => {
    // 1. DCR for Gemini / ChatGPT client
    const dcrRes = await handleOAuthRequest(
      new Request('https://finance-pal.app/oauth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          client_name: 'Gemini E2E',
          redirect_uris: ['https://gemini.google.com/callback'],
        }),
      }),
    );
    expect(dcrRes.status).toBe(201);
    const { client_id: clientId } = (await dcrRes.json()) as { client_id: string };

    const verifier = 'phase4_e2e_verifier_secret_value_at_least_43_chars';
    const challenge = sha256Base64Url(verifier);

    // 2. Adversarial MFA check: user with verified TOTP at AAL1 is blocked with 403 mfa_aal2_required
    const aal1Res = await handleOAuthRequest(
      new Request('https://finance-pal.app/oauth/consent-decision', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'https://finance-pal.app',
          Authorization: 'Bearer supabase-aal1-jwt',
        },
        body: JSON.stringify({
          decision: 'approve',
          client_id: clientId,
          redirect_uri: 'https://gemini.google.com/callback',
          state: 'st-aal1',
          code_challenge: challenge,
          code_challenge_method: 'S256',
          resource: 'https://finance-pal.app/mcp',
          read_only: false,
          scopes: [...MCP_ALL_SCOPES],
        }),
      }),
    );
    expect(aal1Res.status).toBe(403);
    expect(JSON.stringify(await aal1Res.json())).toContain('mfa_aal2_required');

    // 3. Authorize User A (AAL2, all 12 scopes) + exchange PKCE code
    const authorizeUser = async (bearer: string, stateTag: string) => {
      const cRes = await handleOAuthRequest(
        new Request('https://finance-pal.app/oauth/consent-decision', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Origin: 'https://finance-pal.app',
            Authorization: `Bearer ${bearer}`,
          },
          body: JSON.stringify({
            decision: 'approve',
            client_id: clientId,
            redirect_uri: 'https://gemini.google.com/callback',
            state: stateTag,
            code_challenge: challenge,
            code_challenge_method: 'S256',
            resource: 'https://finance-pal.app/mcp',
            read_only: false,
            scopes: [...MCP_ALL_SCOPES],
          }),
        }),
      );
      expect(cRes.status).toBe(200);
      const { redirectTo } = (await cRes.json()) as { redirectTo: string };
      const code = new URL(redirectTo).searchParams.get('code')!;
      const tRes = await handleOAuthRequest(
        new Request('https://finance-pal.app/oauth/token', {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({
            grant_type: 'authorization_code',
            client_id: clientId,
            code,
            redirect_uri: 'https://gemini.google.com/callback',
            code_verifier: verifier,
            resource: 'https://finance-pal.app/mcp',
          }).toString(),
        }),
      );
      expect(tRes.status).toBe(200);
      return (await tRes.json()) as { access_token: string; refresh_token: string };
    };

    const userATokens = await authorizeUser('supabase-aal2-jwt', 'st-user-a');
    const userBTokens = await authorizeUser('supabase-userb-jwt', 'st-user-b');

    const callAs = async (accessToken: string, id: number, name: string, args: Record<string, unknown>) => {
      const res = await handleMcpRequest(
        new Request('https://finance-pal.app/mcp', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${accessToken}`,
          },
          body: JSON.stringify({ jsonrpc: '2.0', id, method: 'tools/call', params: { name, arguments: args } }),
        }),
      );
      expect(res.status).toBe(200);
      return (await res.json()) as {
        result: { isError?: boolean; structuredContent: Record<string, unknown> };
      };
    };

    // 4. Create Cash + Bank Accounts & edit Bank Account
    const cashAcc = await callAs(userATokens.access_token, 10, 'create_account', {
      name: '[E2E] Efectivo Caja',
      type: 'cash',
      currency: 'MXN',
      initial_balance: 1500,
      denominations: [{ value: 500, count: 3, kind: 'bill' }],
    });
    expect(cashAcc.result.isError).toBeFalsy();
    const cashId = String(cashAcc.result.structuredContent.id);

    const bankAcc = await callAs(userATokens.access_token, 11, 'create_account', {
      name: '[E2E] Cuenta Débito BBVA',
      type: 'bank',
      currency: 'MXN',
      initial_balance: 5000,
      bank: 'BBVA',
      clabe: '012180001234567890',
      holder_name: 'Cuenta Pruebas E2E',
    });
    expect(bankAcc.result.isError).toBeFalsy();
    const bankId = String(bankAcc.result.structuredContent.id);

    const updBank = await callAs(userATokens.access_token, 12, 'update_account', {
      account_id: bankId,
      name: '[E2E] Santander Nómina',
      bank: 'Santander',
      clabe: '014180009876543210',
      initial_balance: 6000,
    });
    expect(updBank.result.isError).toBeFalsy();

    // 5. Internal transfer + external SPEI transfer details + edit
    const transferTx = await callAs(userATokens.access_token, 13, 'create_transaction', {
      type: 'transfer',
      category: 'Transferencia',
      concept: '[E2E] Retiro Cajero',
      amount: 300,
      payment_method: 'transfer',
      account_id: bankId,
      transfer_to_account_id: cashId,
    });
    expect(transferTx.result.isError).toBeFalsy();

    const speiTx = await callAs(userATokens.access_token, 14, 'create_transaction', {
      type: 'expense',
      category: 'Servicios',
      concept: '[E2E] Pago Proveedor SPEI',
      amount: 250,
      payment_method: 'transfer',
      account_id: bankId,
      external_payee: { name: 'Juan López', bank: 'Nu México', clabe: '638180000123456789' },
    });
    expect(speiTx.result.isError).toBeFalsy();
    const speiTxId = String(speiTx.result.structuredContent.id);

    const updSpei = await callAs(userATokens.access_token, 15, 'update_transaction', {
      transaction_id: speiTxId,
      amount: 275,
      external_payee: null,
    });
    expect(updSpei.result.structuredContent.external_payee).toBeNull();

    // 6. Folder + Exact "Mica Tecno CAMON 50 Ultra" + contribute + withdraw + update_goal
    const folder = await callAs(userATokens.access_token, 16, 'create_goal_folder', {
      name: '[E2E] Protección y Fundas',
      color: 'gradient-sunset',
      icon: { kind: 'icon', value: 'smartphone' },
      order: 1,
    });
    const folderId = String(folder.result.structuredContent.id);

    const mica = await callAs(userATokens.access_token, 17, 'create_goal', {
      name: 'Mica Tecno CAMON 50 Ultra',
      target: 119,
      saved: 0,
      image_url: 'https://attifunda.com/cdn/shop/files/tecno_camon_50_pro_HD_01_main_1024x1024@2x.jpg?v=1795993151',
      purchase_url: 'https://attifunda.com/products/2-micas-de-hidrogel-para-tecno-camon-50-pro',
      description: 'Protector de pantalla flexible de hidrogel HD. Incluye 2 unidades.',
      folder_id: folderId,
      color: 'gradient-ocean',
      pinned: true,
    });
    expect(mica.result.isError).toBeFalsy();
    const micaId = String(mica.result.structuredContent.id);

    await callAs(userATokens.access_token, 18, 'contribute_goal', {
      goal_id: micaId,
      amount: 70,
      account_id: bankId,
      note: 'Primer abono',
    });
    const withdraw = await callAs(userATokens.access_token, 19, 'contribute_goal', {
      goal_id: micaId,
      amount: -20,
      account_id: bankId,
      note: 'Ajuste',
    });
    expect(withdraw.result.structuredContent.saved).toBe(50);

    const clearDeadline = await callAs(userATokens.access_token, 20, 'update_goal', {
      goal_id: micaId,
      deadline: null,
      description: 'Protector de pantalla flexible de hidrogel HD. [Verificado compatible]',
    });
    expect(clearDeadline.result.structuredContent.deadline).toBeNull();

    // 7. Fixed item + Debt & Debt Payment + Updates
    const fixed = await callAs(userATokens.access_token, 21, 'create_fixed_item', {
      type: 'expense_fixed',
      category: 'Suscripciones',
      concept: '[E2E] Internet',
      amount: 699,
      frequency: 'monthly',
      pay_day: 15,
    });
    await callAs(userATokens.access_token, 22, 'update_fixed_item', {
      fixed_item_id: String(fixed.result.structuredContent.id),
      amount: 799,
    });

    const debt = await callAs(userATokens.access_token, 23, 'create_debt', {
      person: '[E2E] Carlos Pérez',
      concept: 'Cena',
      amount: 600,
      direction: 'owed_to_me',
    });
    const debtId = String(debt.result.structuredContent.id);
    await callAs(userATokens.access_token, 24, 'update_debt', { debt_id: debtId, amount: 650 });

    const debtPay = await callAs(userATokens.access_token, 25, 'record_debt_payment', {
      debt_id: debtId,
      amount: 250,
      payment_method: 'transfer',
      account_id: bankId,
      external_payee: { name: 'Carlos Pérez', bank: 'BBVA', clabe: '4321' },
    });
    await callAs(userATokens.access_token, 26, 'update_debt_payment', {
      payment_id: String(debtPay.result.structuredContent.id),
      amount: 300,
    });

    // 8. Soft-delete goal & folder -> list_trash -> restore_trash_item
    const prepGoal = await callAs(userATokens.access_token, 27, 'prepare_soft_delete', {
      entity_type: 'goal',
      entity_id: micaId,
    });
    const goalToken = String(prepGoal.result.structuredContent.confirmation_token);
    await callAs(userATokens.access_token, 28, 'confirm_soft_delete', { confirmation_token: goalToken });

    const trashRes = await callAs(userATokens.access_token, 29, 'list_trash', {});
    expect(trashRes.result.structuredContent.count).toBe(1);

    const restoredGoal = await callAs(userATokens.access_token, 30, 'restore_trash_item', {
      entity_type: 'goal',
      entity_id: micaId,
    });
    expect(restoredGoal.result.structuredContent.restored).toBe(true);
    const activeGoals = await callAs(userATokens.access_token, 31, 'list_goals', {});
    expect(activeGoals.result.structuredContent.count).toBe(1);

    // 9. Cross-user IDOR isolation: User B cannot edit or delete User A's goal
    const idorGoal = await callAs(userBTokens.access_token, 32, 'update_goal', {
      goal_id: micaId,
      name: 'Hijacked',
    });
    expect(idorGoal.result.isError).toBe(true);
    expect(JSON.stringify(idorGoal.result)).toContain('GOAL_NOT_FOUND');

    const idorDel = await callAs(userBTokens.access_token, 33, 'prepare_soft_delete', {
      entity_type: 'goal',
      entity_id: micaId,
    });
    expect(idorDel.result.isError).toBe(true);
    expect(JSON.stringify(idorDel.result)).toContain('ENTITY_NOT_FOUND');

    // 10. Read-only mode and Kill Switch enforcement
    const userAGrant = dbState.grants.find((g) => g.user_id === userId)!;
    userAGrant.read_only = true;
    const roDenied = await callAs(userATokens.access_token, 34, 'update_goal', {
      goal_id: micaId,
      name: 'Blocked RO',
    });
    expect(roDenied.result.isError).toBe(true);
    expect(JSON.stringify(roDenied.result)).toContain('READ_ONLY_MODE_ACTIVE');

    userAGrant.read_only = false;
    dbState.userSettings[0].mcp_enabled = false;
    const killDenied = await callAs(userATokens.access_token, 35, 'list_goals', {});
    expect(killDenied.result.isError).toBe(true);
    expect(JSON.stringify(killDenied.result)).toContain('MCP_DISABLED_BY_USER');
  });
});
