import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const MIGRATION_PATH = path.resolve(
  __dirname,
  '../../supabase/migrations/20261116000000_mcp_oauth_and_security.sql',
);
const GRACE_MIGRATION_PATH = path.resolve(
  __dirname,
  '../../supabase/migrations/20261203000000_mcp_refresh_grace_window.sql',
);

const sql = fs.readFileSync(MIGRATION_PATH, 'utf8');
const sqlNoComments = sql.replace(/--.*$/gm, '');
const graceSql = fs.readFileSync(GRACE_MIGRATION_PATH, 'utf8');
const graceSqlNoComments = graceSql.replace(/--.*$/gm, '');

describe('Phase 1 Migration Contract (20261116000000_mcp_oauth_and_security.sql)', () => {
  it('never uses SET ROLE or SET LOCAL ROLE inside SECURITY DEFINER functions (PG17 guard)', () => {
    expect(sqlNoComments).not.toMatch(/SET\s+(LOCAL\s+)?ROLE\b/i);
  });

  it('adds mcp_enabled kill switch, ensures deleted_at columns and hardens goal_folders RLS', () => {
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS mcp_enabled BOOLEAN NOT NULL DEFAULT true');
    expect(sql).toContain('ALTER TABLE public.transactions ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;');
    expect(sql).toContain('ALTER TABLE public.goal_folders ENABLE ROW LEVEL SECURITY');
  });

  it('schedules daily pg_cron cleanup for mcp_cleanup_expired()', () => {
    expect(sql).toContain('CREATE EXTENSION IF NOT EXISTS pg_cron;');
    expect(sql).toContain("'mcp-cleanup-expired-daily'");
    expect(sql).toContain('SELECT public.mcp_cleanup_expired();');
  });

  it('creates all 8 mcp_* tables with ENABLE and FORCE ROW LEVEL SECURITY', () => {
    const tables = [
      'mcp_oauth_clients',
      'mcp_oauth_grants',
      'mcp_oauth_codes',
      'mcp_refresh_tokens',
      'mcp_rate_limits',
      'mcp_audit_log',
      'mcp_idempotency_keys',
      'mcp_delete_confirmations',
    ];
    for (const table of tables) {
      expect(sql).toContain(`CREATE TABLE IF NOT EXISTS public.${table}`);
      expect(sql).toContain(`ALTER TABLE public.${table} ENABLE ROW LEVEL SECURITY`);
      expect(sql).toContain(`ALTER TABLE public.${table} FORCE ROW LEVEL SECURITY`);
      expect(sql).toContain(`GRANT ALL ON public.${table} TO service_role`);
    }
  });

  it('locks down MCP gateway RPCs to service_role and requires is_mfa_compliant() + search_path', () => {
    const gatewayRpcs = [
      'mcp_assert_grant_context',
      'mcp_check_rate_limit',
      'mcp_compute_account_balances',
      'mcp_get_financial_overview',
      'mcp_list_accounts',
      'mcp_list_transactions',
      'mcp_get_spending_by_category',
      'mcp_list_fixed_items',
      'mcp_list_goals',
      'mcp_list_debts',
      'mcp_get_budget_60_20_20_status',
      'mcp_create_transaction',
      'mcp_update_transaction',
      'mcp_toggle_fixed_item',
      'mcp_create_fixed_item',
      'mcp_contribute_goal',
      'mcp_record_debt_payment',
      'mcp_create_goal',
      'mcp_create_debt',
      'mcp_prepare_soft_delete',
      'mcp_confirm_soft_delete',
      'mcp_cleanup_expired',
    ];

    for (const fn of gatewayRpcs) {
      expect(sql).toContain(`CREATE OR REPLACE FUNCTION public.${fn}(`);
      expect(sql).toMatch(new RegExp(`REVOKE ALL ON FUNCTION public\\.${fn}\\([^)]*\\) FROM PUBLIC, anon, authenticated;`, 's'));
      expect(sql).toMatch(new RegExp(`GRANT EXECUTE ON FUNCTION public\\.${fn}\\([^)]*\\) TO service_role;`, 's'));
    }

    expect(sql).toContain('SET search_path = \'\'');
    expect(sql).toContain('public.is_mfa_compliant()');
    expect(sql).toContain("pg_catalog.set_config('statement_timeout', '3000ms', true)");
  });

  it('defines the 3 authenticated recovery trash RPCs and protects scheduled txs and accounts', () => {
    for (const fn of ['list_soft_deleted_items', 'restore_soft_deleted_item', 'purge_soft_deleted_item']) {
      expect(sql).toContain(`CREATE OR REPLACE FUNCTION public.${fn}(`);
      expect(sql).toMatch(new RegExp(`GRANT EXECUTE ON FUNCTION public\\.${fn}\\([^)]*\\) TO authenticated, service_role;`, 's'));
    }

    expect(sql).toContain("IF p_entity_type = 'account' THEN");
    expect(sql).toContain('ACCOUNT_SOFT_DELETE_NOT_ALLOWED');
    expect(sql).toContain('v_tx.fixed_id IS NOT NULL');
    expect(sql).toContain('v_fixed_id IS NOT NULL');
    expect(sql).toContain('SCHEDULED_TX_IMMUTABLE');
  });

  it('never leaks bank/payee PII columns inside MCP read RPCs', () => {
    const readSection = sql
      .slice(sql.indexOf('-- Read RPC 1:'), sql.indexOf('-- 1.3 Idempotency'))
      .replace(/--.*$/gm, '');
    for (const forbidden of ['clabe', 'bank', 'holder_name', 'external_payee', 'receipt_url', 'purchase_url']) {
      expect(readSection).not.toContain(forbidden);
    }
  });
});

describe('Refresh Grace Window Migration Contract (20261203000000_mcp_refresh_grace_window.sql)', () => {
  it('never uses SET ROLE or SET LOCAL ROLE inside SECURITY DEFINER functions (PG17 guard)', () => {
    expect(graceSqlNoComments).not.toMatch(/SET\s+(LOCAL\s+)?ROLE\b/i);
  });

  it('adds rotated_next_token_enc, defines atomic FOR UPDATE rotation RPC locked to service_role, and clears expired grace tokens', () => {
    expect(graceSql).toContain('ADD COLUMN IF NOT EXISTS rotated_next_token_enc TEXT;');
    expect(graceSql).toContain('CREATE OR REPLACE FUNCTION public.mcp_rotate_refresh_token(');
    expect(graceSql).toContain('FOR UPDATE;');
    expect(graceSql).toContain("SET search_path = ''");
    expect(graceSql).toContain("pg_catalog.set_config('statement_timeout', '3000ms', true)");
    expect(graceSql).toMatch(
      /REVOKE ALL ON FUNCTION public\.mcp_rotate_refresh_token\([^)]*\) FROM PUBLIC, anon, authenticated;/s,
    );
    expect(graceSql).toMatch(
      /GRANT EXECUTE ON FUNCTION public\.mcp_rotate_refresh_token\([^)]*\) TO service_role;/s,
    );
    expect(graceSql).toContain('SET rotated_next_token_enc = NULL');
  });
});

const PHASE2_MIGRATION_PATH = path.resolve(
  __dirname,
  '../../supabase/migrations/20261204000000_mcp_full_domain_control.sql',
);

const phase2Sql = fs.readFileSync(PHASE2_MIGRATION_PATH, 'utf8');
const phase2SqlNoComments = phase2Sql.replace(/--.*$/gm, '');

function phase2Function(name: string): string {
  const start = phase2Sql.indexOf(`CREATE OR REPLACE FUNCTION public.${name}(`);
  expect(start, `missing function ${name}`).toBeGreaterThan(-1);
  const end = phase2Sql.indexOf('$$;', start);
  expect(end, `unterminated function ${name}`).toBeGreaterThan(start);
  return phase2Sql.slice(start, end + 3);
}

describe('Phase 2 Full Domain Migration Contract (20261204000000_mcp_full_domain_control.sql)', () => {
  it('is PG17 safe and never uses SET ROLE or SET LOCAL ROLE', () => {
    expect(fs.existsSync(PHASE2_MIGRATION_PATH)).toBe(true);
    expect(phase2SqlNoComments).not.toMatch(/SET\s+(LOCAL\s+)?ROLE\b/i);
  });

  it('adds goals.description with its length check and the four partial indexes', () => {
    expect(phase2Sql).toContain('ADD COLUMN IF NOT EXISTS description TEXT;');
    expect(phase2Sql).toContain('goals_description_length_check');
    expect(phase2Sql).toMatch(
      /CHECK \(description IS NULL OR char_length\(description\) <= 2000\)/,
    );

    for (const index of [
      'idx_accounts_user_active',
      'idx_transactions_user_date_active',
      'idx_goals_user_folder_active',
      'idx_goal_folders_user_order_active',
    ]) {
      expect(phase2Sql).toContain(`CREATE INDEX IF NOT EXISTS ${index}`);
      expect(phase2Sql).toMatch(
        new RegExp(`CREATE INDEX IF NOT EXISTS ${index}[\\s\\S]*?WHERE deleted_at IS NULL;`),
      );
    }
  });

  it('supports goal_folder in the unified 30-day trash across MCP and human RPCs', () => {
    expect(phase2Sql).toContain(
      "CHECK (entity_type IN ('transaction', 'fixed_item', 'goal', 'goal_folder', 'debt', 'debt_payment'))",
    );

    for (const fn of ['mcp_prepare_soft_delete', 'mcp_confirm_soft_delete', 'mcp_restore_trash_item']) {
      expect(phase2Function(fn)).toContain("'goal_folder'");
    }
    for (const fn of ['list_soft_deleted_items', 'restore_soft_deleted_item', 'purge_soft_deleted_item']) {
      expect(phase2Function(fn)).toContain("'goal_folder'");
    }
  });

  const scopedRpcs: Array<{ name: string; scope: string; write: boolean }> = [
    { name: 'mcp_list_accounts', scope: 'mcp:read:accounts', write: false },
    { name: 'mcp_list_transactions', scope: 'mcp:read:transactions', write: false },
    { name: 'mcp_get_spending_by_category', scope: 'mcp:read:transactions', write: false },
    { name: 'mcp_list_fixed_items', scope: 'mcp:read:fixed_items', write: false },
    { name: 'mcp_list_goals', scope: 'mcp:read:goals', write: false },
    { name: 'mcp_list_goal_folders', scope: 'mcp:read:goals', write: false },
    { name: 'mcp_list_debts', scope: 'mcp:read:debts', write: false },
    { name: 'mcp_list_trash', scope: 'mcp:delete:soft', write: false },
    { name: 'mcp_create_account', scope: 'mcp:write:accounts', write: true },
    { name: 'mcp_update_account', scope: 'mcp:write:accounts', write: true },
    { name: 'mcp_create_transaction', scope: 'mcp:write:transactions', write: true },
    { name: 'mcp_update_transaction', scope: 'mcp:write:transactions', write: true },
    { name: 'mcp_create_fixed_item', scope: 'mcp:write:fixed_items', write: true },
    { name: 'mcp_update_fixed_item', scope: 'mcp:write:fixed_items', write: true },
    { name: 'mcp_create_goal', scope: 'mcp:write:goals', write: true },
    { name: 'mcp_update_goal', scope: 'mcp:write:goals', write: true },
    { name: 'mcp_contribute_goal', scope: 'mcp:write:goals', write: true },
    { name: 'mcp_create_goal_folder', scope: 'mcp:write:goals', write: true },
    { name: 'mcp_update_goal_folder', scope: 'mcp:write:goals', write: true },
    { name: 'mcp_create_debt', scope: 'mcp:write:debts', write: true },
    { name: 'mcp_update_debt', scope: 'mcp:write:debts', write: true },
    { name: 'mcp_record_debt_payment', scope: 'mcp:write:debts', write: true },
    { name: 'mcp_update_debt_payment', scope: 'mcp:write:debts', write: true },
    { name: 'mcp_prepare_soft_delete', scope: 'mcp:delete:soft', write: true },
    { name: 'mcp_confirm_soft_delete', scope: 'mcp:delete:soft', write: true },
    { name: 'mcp_restore_trash_item', scope: 'mcp:delete:soft', write: true },
  ];

  it('locks every Phase 2 RPC to service_role with SECURITY DEFINER, empty search_path and timeout', () => {
    for (const { name, scope, write } of scopedRpcs) {
      const block = phase2Function(name);
      expect(block, name).toContain('SECURITY DEFINER');
      expect(block, name).toContain("SET search_path = ''");
      expect(block, name).toContain("statement_timeout', '3000ms'");
      expect(block, name).toMatch(
        new RegExp(`mcp_assert_grant_context\\(p_grant_id, '${scope}', ${write}\\)`),
      );
      expect(phase2Sql).toMatch(
        new RegExp(`REVOKE ALL ON FUNCTION public\\.${name}\\([^)]*\\) FROM PUBLIC, anon, authenticated;`, 's'),
      );
      expect(phase2Sql).toMatch(
        new RegExp(`GRANT EXECUTE ON FUNCTION public\\.${name}\\([^)]*\\) TO service_role;`, 's'),
      );
    }
  });

  it('keeps sensitive or destructive surfaces out of the MCP tools', () => {
    for (const { name } of scopedRpcs) {
      const block = phase2Function(name);
      expect(block, name).not.toMatch(/\breceipt(_url)?\b/i);
      expect(block, name).not.toContain('purge_soft_deleted_item');
    }

    expect(phase2SqlNoComments).not.toMatch(/\bemail\b/i);
    expect(phase2SqlNoComments).not.toMatch(/user_sessions|push_subscriptions/i);
    expect(phase2SqlNoComments).not.toMatch(/DELETE\s+FROM\s+public\.accounts/i);
    expect(phase2Sql).toContain('ACCOUNT_SOFT_DELETE_NOT_ALLOWED');
  });

  it('defines the SQL validators: safe URL, icon, payee, CLABE, denominations and folder cycles', () => {
    const safeUrl = phase2Function('mcp_validate_safe_url');
    expect(safeUrl).toContain('INVALID_URL');
    expect(safeUrl).toContain('URL_MUST_BE_HTTPS');
    expect(safeUrl).toContain('localhost');
    expect(safeUrl).toContain('v_a = 169 AND v_b = 254');
    expect(safeUrl).toContain('[[:cntrl:]]');

    const icon = phase2Function('mcp_validate_icon');
    expect(icon).toContain("'icon'");
    expect(icon).toContain("'emoji'");
    expect(icon).toContain("'image'");
    expect(icon).toContain('INVALID_ICON');
    expect(icon).toContain('data:image/(png|jpe?g|webp|gif|avif);base64');

    const payee = phase2Function('mcp_validate_external_payee');
    expect(payee).toContain('INVALID_EXTERNAL_PAYEE');
    expect(payee).toContain('EXTERNAL_PAYEE_REQUIRES_TRANSFER');
    expect(payee).toContain('INVALID_CLABE');
    expect(payee).toContain('^([0-9]{4}|[0-9]{18})$');

    const denominations = phase2Function('mcp_validate_denominations');
    expect(denominations).toContain('DENOMINATIONS_REQUIRE_CASH_ACCOUNT');
    expect(denominations).toContain('INVALID_DENOMINATIONS');
    expect(denominations).toContain('DENOMINATIONS_TOTAL_MISMATCH');

    const folder = phase2Function('mcp_validate_goal_folder_parent');
    expect(folder).toContain('WITH RECURSIVE');
    expect(folder).toContain('GOAL_FOLDER_CYCLE');
    expect(folder).toContain('GOAL_FOLDER_DEPTH_EXCEEDED');
    expect(folder).toContain('a.depth < 21');
    expect(folder).toContain('v_depth >= 20');
  });

  it('supports full updates with explicit p_clear_* flags', () => {
    const clearable: Array<{ name: string; flags: string[] }> = [
      {
        name: 'mcp_update_account',
        flags: ['p_clear_bank', 'p_clear_clabe', 'p_clear_holder_name', 'p_clear_denominations'],
      },
      {
        name: 'mcp_update_transaction',
        flags: ['p_clear_note', 'p_clear_external_payee', 'p_clear_icon'],
      },
      {
        name: 'mcp_update_fixed_item',
        flags: [
          'p_clear_pay_day',
          'p_clear_pay_week_day',
          'p_clear_note',
          'p_clear_icon',
          'p_clear_account',
        ],
      },
      {
        name: 'mcp_update_goal',
        flags: [
          'p_clear_deadline',
          'p_clear_description',
          'p_clear_purchase_url',
          'p_clear_folder_id',
          'p_clear_icon',
        ],
      },
      {
        name: 'mcp_update_goal_folder',
        flags: ['p_clear_parent', 'p_clear_icon'],
      },
      {
        name: 'mcp_update_debt',
        flags: ['p_clear_due_date', 'p_clear_account', 'p_clear_note', 'p_clear_icon'],
      },
      {
        name: 'mcp_update_debt_payment',
        flags: ['p_clear_note', 'p_clear_external_payee', 'p_clear_transfer_target'],
      },
    ];

    for (const { name, flags } of clearable) {
      const block = phase2Function(name);
      for (const flag of flags) {
        expect(block, `${name}.${flag}`).toContain(flag);
        expect(block, `${name}.${flag} wins over new values`).toMatch(
          new RegExp(`(?:CASE WHEN|IF) COALESCE\\(${flag}, false\\) THEN(?: NULL)?`),
        );
      }
    }
  });

  it('restricts internal validators to service_role and human trash RPCs to authenticated + service_role', () => {
    for (const fn of [
      'mcp_validate_safe_url',
      'mcp_validate_icon',
      'mcp_validate_external_payee',
      'mcp_validate_denominations',
      'mcp_validate_goal_folder_parent',
    ]) {
      const block = phase2Function(fn);
      expect(block).toContain('SECURITY DEFINER');
      expect(block).toContain("SET search_path = ''");
      expect(phase2Sql).toMatch(
        new RegExp(`REVOKE ALL ON FUNCTION public\\.${fn}\\([^)]*\\) FROM PUBLIC, anon, authenticated;`, 's'),
      );
      expect(phase2Sql).toMatch(
        new RegExp(`GRANT EXECUTE ON FUNCTION public\\.${fn}\\([^)]*\\) TO service_role;`, 's'),
      );
    }

    for (const fn of ['list_soft_deleted_items', 'restore_soft_deleted_item', 'purge_soft_deleted_item']) {
      expect(phase2Sql).toMatch(
        new RegExp(`GRANT EXECUTE ON FUNCTION public\\.${fn}\\([^)]*\\) TO authenticated, service_role;`, 's'),
      );
    }

    expect(phase2Function('mcp_get_spending_by_category')).toContain("INTERVAL '365 days'");
    expect(phase2Sql).toContain('ALTER TABLE public.goal_folders');
    expect(phase2Sql).toContain('ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ');
    const softDelBlock = phase2Function('mcp_confirm_soft_delete');
    expect(softDelBlock).toContain('SET folder_id = NULL');
    expect(softDelBlock).toContain('SET parent_id = NULL');
    expect(phase2Sql.match(/(?:\bAS|DO)\s+\$\$/g)?.length).toBe(phase2Sql.match(/\$\$;/g)?.length);
  });
});
