-- ============================================================================
-- Migration: 20261226000000_goal_spending_redemption.sql
-- Purpose: Goal spending & redemption accounting (goal_meta on transactions,
--          achieved_at / finalized_at / surplus_dispositions on goals),
--          hardened SECURITY INVOKER safe view, and MCP RPCs (spend_goal,
--          finalize_goal, updated balance/overview/tx/goal RPCs).
-- Idempotent: Safe to re-run on PostgreSQL 17 (Supabase Free Tier).
-- ============================================================================

-- 1. Columns & constraints on transactions and goals
ALTER TABLE public.transactions
  ADD COLUMN IF NOT EXISTS goal_meta jsonb;

ALTER TABLE public.transactions
  DROP CONSTRAINT IF EXISTS chk_transactions_goal_meta,
  ADD CONSTRAINT chk_transactions_goal_meta
    CHECK (
      goal_meta IS NULL
      OR (
        jsonb_typeof(goal_meta) = 'object'
        AND (goal_meta->>'goalId') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        AND jsonb_typeof(goal_meta->'fundedCents') = 'number'
        AND (goal_meta->>'fundedCents')::numeric >= 0
        AND jsonb_typeof(goal_meta->'accountReleases') = 'array'
      )
    );

ALTER TABLE public.goals
  ADD COLUMN IF NOT EXISTS achieved_at timestamptz,
  ADD COLUMN IF NOT EXISTS finalized_at timestamptz,
  ADD COLUMN IF NOT EXISTS surplus_dispositions jsonb NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE public.goals
  DROP CONSTRAINT IF EXISTS chk_goals_surplus_dispositions,
  ADD CONSTRAINT chk_goals_surplus_dispositions
    CHECK (jsonb_typeof(surplus_dispositions) = 'array');

-- Stamp achieved_at for existing completed goals (idempotent)
UPDATE public.goals
SET achieved_at = COALESCE(updated_at, created_at, pg_catalog.now())
WHERE achieved_at IS NULL
  AND target > 0
  AND COALESCE(saved, 0) >= target;

-- 2. Recreate transactions_safe view with goal_meta (SECURITY INVOKER + SECURITY BARRIER)
DROP VIEW IF EXISTS public.transactions_safe;
CREATE VIEW public.transactions_safe
WITH (security_invoker = true, security_barrier = true) AS
SELECT id, user_id, type, category, concept, amount, date, note, icon,
       payment_method, fixed_id, account_id, transfer_to_account_id,
       external_payee, receipt, installments, is_yield, goal_meta,
       created_at, updated_at
FROM public.transactions
WHERE deleted_at IS NULL;
REVOKE ALL ON public.transactions_safe FROM PUBLIC, anon;
GRANT SELECT ON public.transactions_safe TO authenticated;

-- 3. Drop prior overloaded MCP signatures before redefining
DROP FUNCTION IF EXISTS public.mcp_create_transaction(UUID, TEXT, TEXT, TEXT, TEXT, NUMERIC, TIMESTAMPTZ, UUID, UUID, TEXT, TEXT, JSONB, JSONB, JSONB, BOOLEAN);
DROP FUNCTION IF EXISTS public.mcp_update_transaction(UUID, TEXT, UUID, TEXT, TEXT, TEXT, NUMERIC, TIMESTAMPTZ, TEXT, JSONB, TEXT, UUID, UUID, JSONB, BOOLEAN, BOOLEAN, BOOLEAN, JSONB, BOOLEAN, BOOLEAN);

-- 4. Validator helper for goal_meta
CREATE OR REPLACE FUNCTION public.mcp_validate_goal_meta(p_meta JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_rel JSONB;
BEGIN
  IF p_meta IS NULL OR p_meta = 'null'::jsonb THEN
    RETURN NULL;
  END IF;

  IF pg_catalog.jsonb_typeof(p_meta) <> 'object' THEN
    RAISE EXCEPTION 'INVALID_GOAL_META';
  END IF;

  IF COALESCE(p_meta ->> 'goalId', '') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
    RAISE EXCEPTION 'INVALID_GOAL_META';
  END IF;

  IF pg_catalog.jsonb_typeof(p_meta -> 'fundedCents') <> 'number'
     OR (p_meta ->> 'fundedCents')::numeric < 0 THEN
    RAISE EXCEPTION 'INVALID_GOAL_META';
  END IF;

  IF pg_catalog.jsonb_typeof(p_meta -> 'accountReleases') <> 'array' THEN
    RAISE EXCEPTION 'INVALID_GOAL_META';
  END IF;

  FOR v_rel IN SELECT * FROM pg_catalog.jsonb_array_elements(p_meta -> 'accountReleases')
  LOOP
    IF pg_catalog.jsonb_typeof(v_rel) <> 'object'
       OR COALESCE(v_rel ->> 'accountId', '') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
       OR pg_catalog.jsonb_typeof(v_rel -> 'cents') <> 'number'
       OR (v_rel ->> 'cents')::numeric <= 0 THEN
      RAISE EXCEPTION 'INVALID_GOAL_META';
    END IF;
  END LOOP;

  RETURN p_meta;
END;
$$;

REVOKE ALL ON FUNCTION public.mcp_validate_goal_meta(JSONB) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mcp_validate_goal_meta(JSONB) TO service_role;

-- 5. Helper: sum goal_meta.fundedCents + surplus_dispositions for a goal
CREATE OR REPLACE FUNCTION public.mcp_goal_available_cents(p_user_id UUID, p_goal_id UUID)
RETURNS BIGINT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_saved_cents BIGINT := 0;
  v_spent_cents BIGINT := 0;
  v_disposed_cents BIGINT := 0;
  v_dispositions JSONB := '[]'::jsonb;
  v_disp JSONB;
BEGIN
  SELECT
    pg_catalog.round(GREATEST(0, COALESCE(g.saved, 0)) * 100)::bigint,
    CASE WHEN pg_catalog.jsonb_typeof(g.surplus_dispositions) = 'array'
      THEN g.surplus_dispositions ELSE '[]'::jsonb END
  INTO v_saved_cents, v_dispositions
  FROM public.goals g
  WHERE g.id = p_goal_id AND g.user_id = p_user_id AND g.deleted_at IS NULL;

  SELECT COALESCE(SUM(pg_catalog.round(GREATEST(0, COALESCE((t.goal_meta ->> 'fundedCents')::numeric, 0)))), 0)::bigint
  INTO v_spent_cents
  FROM public.transactions t
  WHERE t.user_id = p_user_id
    AND t.deleted_at IS NULL
    AND t.type = 'expense'
    AND t.goal_meta IS NOT NULL
    AND t.goal_meta ->> 'goalId' = p_goal_id::text;

  FOR v_disp IN SELECT * FROM pg_catalog.jsonb_array_elements(v_dispositions)
  LOOP
    v_disposed_cents := v_disposed_cents + GREATEST(0, pg_catalog.round(COALESCE((v_disp ->> 'amountCents')::numeric, 0))::bigint);
  END LOOP;

  RETURN GREATEST(0, v_saved_cents - v_spent_cents - v_disposed_cents);
END;
$$;

REVOKE ALL ON FUNCTION public.mcp_goal_available_cents(UUID, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mcp_goal_available_cents(UUID, UUID) TO service_role;

-- 6. Update mcp_compute_account_balances to release goal_meta.accountReleases & returned surplus
CREATE OR REPLACE FUNCTION public.mcp_compute_account_balances(p_user_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_cash_acc UUID;
  v_bank_acc UUID;
  v_first_acc UUID;
  v_balances JSONB := '{}'::jsonb;
  v_acc RECORD;
  v_tx RECORD;
  v_goal RECORD;
  v_disp JSONB;
  v_rel JSONB;
  v_debt RECORD;
  v_pay RECORD;
  v_origin UUID;
  v_dest UUID;
  v_bal NUMERIC;
  v_tx_amount NUMERIC;
  v_months INTEGER;
  v_paid_before INTEGER;
  v_total_cents BIGINT;
  v_base BIGINT;
  v_rem BIGINT;
  v_is_i_owe BOOLEAN;
BEGIN
  SELECT id INTO v_cash_acc
  FROM public.accounts
  WHERE user_id = p_user_id AND deleted_at IS NULL AND type = 'cash'
  ORDER BY created_at ASC, id ASC LIMIT 1;

  SELECT id INTO v_bank_acc
  FROM public.accounts
  WHERE user_id = p_user_id AND deleted_at IS NULL AND type = 'bank'
  ORDER BY created_at ASC, id ASC LIMIT 1;
  v_bank_acc := COALESCE(v_bank_acc, v_cash_acc);

  SELECT id INTO v_first_acc
  FROM public.accounts
  WHERE user_id = p_user_id
    AND deleted_at IS NULL
    AND type NOT IN ('credit_card', 'investment')
  ORDER BY created_at ASC, id ASC LIMIT 1;

  FOR v_acc IN
    SELECT id, COALESCE(initial_balance, 0) AS initial_balance
    FROM public.accounts
    WHERE user_id = p_user_id AND deleted_at IS NULL
  LOOP
    v_balances := pg_catalog.jsonb_set(
      v_balances,
      ARRAY[v_acc.id::text],
      pg_catalog.to_jsonb(v_acc.initial_balance)
    );
  END LOOP;

  FOR v_tx IN
    SELECT type, amount, payment_method, account_id, transfer_to_account_id, installments, goal_meta
    FROM public.transactions
    WHERE user_id = p_user_id AND deleted_at IS NULL
  LOOP
    v_origin := COALESCE(
      v_tx.account_id,
      CASE
        WHEN v_tx.payment_method = 'cash' THEN v_cash_acc
        WHEN v_tx.payment_method IN ('transfer', 'card') THEN v_bank_acc
        ELSE COALESCE(v_cash_acc, v_first_acc)
      END
    );

    IF v_tx.type = 'transfer' OR v_tx.transfer_to_account_id IS NOT NULL THEN
      IF v_origin IS NOT NULL AND v_balances ? (v_origin::text) THEN
        v_bal := (v_balances ->> v_origin::text)::numeric - ABS(v_tx.amount);
        v_balances := pg_catalog.jsonb_set(v_balances, ARRAY[v_origin::text], pg_catalog.to_jsonb(v_bal));
      END IF;
      v_dest := v_tx.transfer_to_account_id;
      IF v_dest IS NOT NULL AND v_balances ? (v_dest::text) THEN
        v_bal := (v_balances ->> v_dest::text)::numeric + ABS(v_tx.amount);
        v_balances := pg_catalog.jsonb_set(v_balances, ARRAY[v_dest::text], pg_catalog.to_jsonb(v_bal));
      END IF;
    ELSE
      IF v_origin IS NOT NULL AND v_balances ? (v_origin::text) THEN
        v_tx_amount := ABS(v_tx.amount);
        IF v_tx.type = 'expense'
           AND v_tx.installments IS NOT NULL
           AND pg_catalog.jsonb_typeof(v_tx.installments) = 'object'
           AND COALESCE((v_tx.installments ->> 'months')::integer, 0) > 1
           AND COALESCE((v_tx.installments ->> 'alreadyPaidCount')::integer, 0) > 0 THEN
          v_months := (v_tx.installments ->> 'months')::integer;
          v_paid_before := LEAST(GREATEST((v_tx.installments ->> 'alreadyPaidCount')::integer, 0), v_months - 1);
          v_total_cents := pg_catalog.round(
            COALESCE(NULLIF((v_tx.installments ->> 'totalAmount')::numeric, 0), ABS(v_tx.amount)) * 100
          )::bigint;
          v_base := v_total_cents / v_months;
          v_rem := v_total_cents - (v_base * v_months);
          v_tx_amount := ((v_base * (v_months - v_paid_before)) + GREATEST(0, v_rem - v_paid_before))::numeric / 100.0;
        END IF;
        v_bal := (v_balances ->> v_origin::text)::numeric +
          CASE WHEN v_tx.type = 'income' THEN v_tx_amount ELSE -v_tx_amount END;
        v_balances := pg_catalog.jsonb_set(v_balances, ARRAY[v_origin::text], pg_catalog.to_jsonb(v_bal));
      END IF;

      -- Release goal savings already deducted from origin accounts
      IF v_tx.type = 'expense'
         AND v_tx.goal_meta IS NOT NULL
         AND pg_catalog.jsonb_typeof(v_tx.goal_meta -> 'accountReleases') = 'array' THEN
        FOR v_rel IN SELECT * FROM pg_catalog.jsonb_array_elements(v_tx.goal_meta -> 'accountReleases')
        LOOP
          IF (v_rel ->> 'accountId') IS NOT NULL
             AND v_balances ? (v_rel ->> 'accountId')
             AND COALESCE((v_rel ->> 'cents')::numeric, 0) > 0 THEN
            v_bal := (v_balances ->> (v_rel ->> 'accountId'))::numeric + ((v_rel ->> 'cents')::numeric / 100.0);
            v_balances := pg_catalog.jsonb_set(v_balances, ARRAY[v_rel ->> 'accountId'], pg_catalog.to_jsonb(v_bal));
          END IF;
        END LOOP;
      END IF;
    END IF;
  END LOOP;

  -- Surplus returned from finalized goals
  FOR v_goal IN
    SELECT surplus_dispositions
    FROM public.goals
    WHERE user_id = p_user_id
      AND deleted_at IS NULL
      AND surplus_dispositions IS NOT NULL
      AND pg_catalog.jsonb_typeof(surplus_dispositions) = 'array'
  LOOP
    FOR v_disp IN SELECT * FROM pg_catalog.jsonb_array_elements(v_goal.surplus_dispositions)
    LOOP
      IF (v_disp ->> 'kind') = 'return_to_account'
         AND pg_catalog.jsonb_typeof(v_disp -> 'accountReleases') = 'array' THEN
        FOR v_rel IN SELECT * FROM pg_catalog.jsonb_array_elements(v_disp -> 'accountReleases')
        LOOP
          IF (v_rel ->> 'accountId') IS NOT NULL
             AND v_balances ? (v_rel ->> 'accountId')
             AND COALESCE((v_rel ->> 'cents')::numeric, 0) > 0 THEN
            v_bal := (v_balances ->> (v_rel ->> 'accountId'))::numeric + ((v_rel ->> 'cents')::numeric / 100.0);
            v_balances := pg_catalog.jsonb_set(v_balances, ARRAY[v_rel ->> 'accountId'], pg_catalog.to_jsonb(v_bal));
          END IF;
        END LOOP;
      END IF;
    END LOOP;
  END LOOP;

  FOR v_debt IN
    SELECT id, amount, note, account_id
    FROM public.debts
    WHERE user_id = p_user_id AND deleted_at IS NULL
  LOOP
    v_is_i_owe := COALESCE(v_debt.note, '') LIKE '%[yo_debo]%';

    IF v_debt.account_id IS NOT NULL AND v_balances ? (v_debt.account_id::text) THEN
      v_bal := (v_balances ->> v_debt.account_id::text)::numeric +
        CASE WHEN v_is_i_owe THEN v_debt.amount ELSE -v_debt.amount END;
      v_balances := pg_catalog.jsonb_set(v_balances, ARRAY[v_debt.account_id::text], pg_catalog.to_jsonb(v_bal));
    END IF;

    FOR v_pay IN
      SELECT amount, payment_method, account_id
      FROM public.debt_payments
      WHERE user_id = p_user_id AND debt_id = v_debt.id AND deleted_at IS NULL
    LOOP
      v_origin := COALESCE(
        v_pay.account_id,
        CASE
          WHEN v_pay.payment_method = 'cash' THEN v_cash_acc
          WHEN v_pay.payment_method IN ('transfer', 'card') THEN v_bank_acc
          ELSE COALESCE(v_cash_acc, v_first_acc)
        END
      );
      IF v_origin IS NOT NULL AND v_balances ? (v_origin::text) THEN
        v_bal := (v_balances ->> v_origin::text)::numeric +
          CASE WHEN v_is_i_owe THEN -v_pay.amount ELSE v_pay.amount END;
        v_balances := pg_catalog.jsonb_set(v_balances, ARRAY[v_origin::text], pg_catalog.to_jsonb(v_bal));
      END IF;
    END LOOP;
  END LOOP;

  RETURN v_balances;
END;
$$;

REVOKE ALL ON FUNCTION public.mcp_compute_account_balances(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mcp_compute_account_balances(UUID) TO service_role;

-- 7. Update mcp_list_goals to expose lifecycle & available balance
CREATE OR REPLACE FUNCTION public.mcp_list_goals(p_grant_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id UUID;
  v_items JSONB;
BEGIN
  PERFORM pg_catalog.set_config('statement_timeout', '3000ms', true);
  v_user_id := public.mcp_assert_grant_context(p_grant_id, 'mcp:read:goals', false);

  SELECT COALESCE(
    pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object(
        'id', g.id,
        'name', g.name,
        'description', g.description,
        'target', g.target,
        'saved', COALESCE(g.saved, 0),
        'available', pg_catalog.round(public.mcp_goal_available_cents(v_user_id, g.id)::numeric / 100.0, 2),
        'remaining', GREATEST(0, g.target - COALESCE(g.saved, 0)),
        'progress_pct', CASE WHEN g.target > 0
          THEN LEAST(100, pg_catalog.round((COALESCE(g.saved, 0) / g.target) * 100.0, 2))
          ELSE 0 END,
        'lifecycle', CASE
          WHEN g.finalized_at IS NOT NULL THEN 'finalized'
          WHEN COALESCE(g.saved, 0) >= g.target OR g.achieved_at IS NOT NULL THEN 'ready'
          ELSE 'active' END,
        'achieved_at', g.achieved_at,
        'finalized_at', g.finalized_at,
        'surplus_dispositions', COALESCE(g.surplus_dispositions, '[]'::jsonb),
        'emoji', g.emoji,
        'icon', g.icon,
        'color', g.color,
        'deadline', g.deadline,
        'purchase_url', g.purchase_url,
        'folder_id', g.folder_id,
        'pinned', COALESCE(g.pinned, false),
        'contributions', CASE WHEN pg_catalog.jsonb_typeof(g.contributions) = 'array'
          THEN g.contributions ELSE '[]'::jsonb END,
        'created_at', g.created_at,
        'updated_at', g.updated_at
      )
      ORDER BY COALESCE(g.pinned, false) DESC, g.created_at DESC
    ),
    '[]'::jsonb
  )
  INTO v_items
  FROM public.goals g
  WHERE g.user_id = v_user_id AND g.deleted_at IS NULL;

  RETURN pg_catalog.jsonb_build_object('goals', v_items, 'count', pg_catalog.jsonb_array_length(v_items));
END;
$$;

REVOKE ALL ON FUNCTION public.mcp_list_goals(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mcp_list_goals(UUID) TO service_role;

-- 8. Update mcp_list_transactions to expose goal_meta
CREATE OR REPLACE FUNCTION public.mcp_list_transactions(
  p_grant_id UUID,
  p_start_date TIMESTAMPTZ DEFAULT NULL,
  p_end_date TIMESTAMPTZ DEFAULT NULL,
  p_type TEXT DEFAULT NULL,
  p_category TEXT DEFAULT NULL,
  p_account_id UUID DEFAULT NULL,
  p_search TEXT DEFAULT NULL,
  p_payment_method TEXT DEFAULT NULL,
  p_limit INTEGER DEFAULT 25,
  p_offset INTEGER DEFAULT 0
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id UUID;
  v_start TIMESTAMPTZ;
  v_end TIMESTAMPTZ;
  v_limit INTEGER;
  v_offset INTEGER;
  v_search_esc TEXT;
  v_items JSONB;
BEGIN
  PERFORM pg_catalog.set_config('statement_timeout', '3000ms', true);
  v_user_id := public.mcp_assert_grant_context(p_grant_id, 'mcp:read:transactions', false);
  v_end := COALESCE(p_end_date, pg_catalog.now());
  v_start := COALESCE(p_start_date, v_end - INTERVAL '30 days');

  IF v_start > v_end OR (v_end - v_start) > INTERVAL '365 days' THEN
    RAISE EXCEPTION 'INVALID_DATE_RANGE';
  END IF;

  IF p_payment_method IS NOT NULL
     AND p_payment_method NOT IN ('cash', 'transfer', 'card', 'other') THEN
    RAISE EXCEPTION 'INVALID_PAYMENT_METHOD';
  END IF;

  v_limit := LEAST(GREATEST(COALESCE(p_limit, 25), 1), 50);
  v_offset := GREATEST(COALESCE(p_offset, 0), 0);

  IF p_search IS NOT NULL AND pg_catalog.btrim(p_search) <> '' THEN
    v_search_esc := '%' || pg_catalog.replace(pg_catalog.replace(pg_catalog.replace(
      pg_catalog.btrim(p_search), '\', '\\'), '%', '\%'), '_', '\_') || '%';
  END IF;

  SELECT COALESCE(
    pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object(
        'id', sub.id,
        'type', sub.type,
        'category', sub.category,
        'concept', sub.concept,
        'amount', sub.amount,
        'date', sub.date,
        'note', sub.note,
        'icon', sub.icon,
        'payment_method', sub.payment_method,
        'account_id', sub.account_id,
        'transfer_to_account_id', sub.transfer_to_account_id,
        'external_payee', sub.external_payee,
        'fixed_id', sub.fixed_id,
        'is_scheduled', (sub.fixed_id IS NOT NULL),
        'installments', sub.installments,
        'is_yield', sub.is_yield,
        'goal_meta', sub.goal_meta,
        'created_at', sub.created_at,
        'updated_at', sub.updated_at
      )
    ),
    '[]'::jsonb
  )
  INTO v_items
  FROM (
    SELECT t.id, t.type, t.category, t.concept, t.amount, t.date, t.note,
           t.icon, t.payment_method, t.account_id, t.transfer_to_account_id,
           t.external_payee, t.fixed_id, t.created_at, t.updated_at,
           t.installments, t.is_yield, t.goal_meta
    FROM public.transactions t
    WHERE t.user_id = v_user_id
      AND t.deleted_at IS NULL
      AND t.date >= v_start
      AND t.date <= v_end
      AND (p_type IS NULL OR t.type = p_type)
      AND (p_category IS NULL OR LOWER(t.category) = LOWER(p_category))
      AND (p_account_id IS NULL OR t.account_id = p_account_id OR t.transfer_to_account_id = p_account_id)
      AND (p_payment_method IS NULL OR t.payment_method = p_payment_method)
      AND (
        v_search_esc IS NULL
        OR t.concept ILIKE v_search_esc ESCAPE '\'
        OR t.category ILIKE v_search_esc ESCAPE '\'
        OR COALESCE(t.note, '') ILIKE v_search_esc ESCAPE '\'
        OR COALESCE(t.external_payee ->> 'name', '') ILIKE v_search_esc ESCAPE '\'
      )
    ORDER BY t.date DESC, t.created_at DESC
    LIMIT v_limit
    OFFSET v_offset
  ) sub;

  RETURN pg_catalog.jsonb_build_object(
    'transactions', v_items,
    'count', pg_catalog.jsonb_array_length(v_items),
    'limit', v_limit,
    'offset', v_offset,
    'window', pg_catalog.jsonb_build_object('start_date', v_start, 'end_date', v_end)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.mcp_list_transactions(UUID, TIMESTAMPTZ, TIMESTAMPTZ, TEXT, TEXT, UUID, TEXT, TEXT, INTEGER, INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mcp_list_transactions(UUID, TIMESTAMPTZ, TIMESTAMPTZ, TEXT, TEXT, UUID, TEXT, TEXT, INTEGER, INTEGER) TO service_role;

-- 9. Update mcp_get_financial_overview (exclude Meta income, report available goals total)
CREATE OR REPLACE FUNCTION public.mcp_get_financial_overview(
  p_grant_id UUID,
  p_year INTEGER DEFAULT NULL,
  p_month INTEGER DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id UUID;
  v_year INTEGER;
  v_month INTEGER;
  v_start TIMESTAMPTZ;
  v_end TIMESTAMPTZ;
  v_balances JSONB;
  v_total_balance NUMERIC := 0;
  v_income NUMERIC := 0;
  v_expenses NUMERIC := 0;
  v_savings NUMERIC := 0;
  v_released NUMERIC := 0;
  v_transfers NUMERIC := 0;
  v_tx_count INTEGER := 0;
  v_goals_saved NUMERIC := 0;
  v_goals_target NUMERIC := 0;
  v_owed_to_me NUMERIC := 0;
  v_i_owe NUMERIC := 0;
  v_available_liquid NUMERIC := 0;
  v_investments_total NUMERIC := 0;
  v_credit_cards_used NUMERIC := 0;
BEGIN
  PERFORM pg_catalog.set_config('statement_timeout', '3000ms', true);
  v_user_id := public.mcp_assert_grant_context(p_grant_id, 'mcp:read:overview', false);
  v_year := COALESCE(p_year, EXTRACT(YEAR FROM (pg_catalog.now() AT TIME ZONE 'UTC'))::int);
  v_month := COALESCE(p_month, EXTRACT(MONTH FROM (pg_catalog.now() AT TIME ZONE 'UTC'))::int);

  IF v_year < 2000 OR v_year > 2100 OR v_month < 1 OR v_month > 12 THEN
    RAISE EXCEPTION 'INVALID_PERIOD';
  END IF;

  v_start := pg_catalog.make_timestamptz(v_year, v_month, 1, 0, 0, 0, 'UTC');
  v_end := v_start + INTERVAL '1 month';
  v_balances := public.mcp_compute_account_balances(v_user_id);

  SELECT COALESCE(SUM((kv.value)::numeric), 0)
  INTO v_total_balance
  FROM pg_catalog.jsonb_each_text(v_balances) kv;

  SELECT
    COALESCE(SUM(CASE WHEN a.type IN ('cash', 'bank', 'other')
      THEN GREATEST(0, COALESCE((v_balances ->> a.id::text)::numeric, COALESCE(a.initial_balance, 0)))
      ELSE 0 END), 0),
    COALESCE(SUM(CASE WHEN a.type = 'investment'
      THEN GREATEST(0, COALESCE((v_balances ->> a.id::text)::numeric, COALESCE(a.initial_balance, 0)))
      ELSE 0 END), 0),
    COALESCE(SUM(CASE WHEN a.type = 'credit_card'
      THEN GREATEST(0, -COALESCE((v_balances ->> a.id::text)::numeric, COALESCE(a.initial_balance, 0)))
      ELSE 0 END), 0)
  INTO v_available_liquid, v_investments_total, v_credit_cards_used
  FROM public.accounts a
  WHERE a.user_id = v_user_id AND a.deleted_at IS NULL;

  SELECT
    COALESCE(SUM(CASE WHEN t.date >= v_start AND t.date < v_end AND t.type = 'income' AND t.category <> 'Meta' THEN ABS(t.amount) ELSE 0 END), 0),
    COALESCE(SUM(CASE WHEN t.type = 'expense' AND t.transfer_to_account_id IS NULL
      THEN public.mcp_effective_expense_amount(t.type, t.amount, t.date, t.installments, v_year, v_month)
      ELSE 0 END), 0),
    COALESCE(SUM(CASE
      WHEN t.date >= v_start AND t.date < v_end AND t.type = 'saving' THEN ABS(t.amount)
      WHEN t.date >= v_start AND t.date < v_end AND t.type = 'income' AND t.category = 'Meta' THEN -ABS(t.amount)
      ELSE 0 END), 0),
    COALESCE(SUM(CASE WHEN t.date >= v_start AND t.date < v_end AND (t.type = 'transfer' OR t.transfer_to_account_id IS NOT NULL) THEN ABS(t.amount) ELSE 0 END), 0),
    COUNT(*) FILTER (WHERE t.date >= v_start AND t.date < v_end)::int
  INTO v_income, v_expenses, v_savings, v_transfers, v_tx_count
  FROM public.transactions t
  WHERE t.user_id = v_user_id
    AND t.deleted_at IS NULL
    AND (
      (t.date >= v_start AND t.date < v_end)
      OR (t.type = 'expense' AND t.installments IS NOT NULL)
    );

  SELECT COALESCE(SUM((rel ->> 'cents')::numeric) / 100.0, 0)
  INTO v_released
  FROM public.transactions t,
       pg_catalog.jsonb_array_elements(COALESCE(t.goal_meta -> 'accountReleases', '[]'::jsonb)) rel
  WHERE t.user_id = v_user_id
    AND t.deleted_at IS NULL
    AND t.type = 'expense'
    AND t.goal_meta IS NOT NULL
    AND t.date >= v_start
    AND t.date < v_end;

  v_savings := v_savings - v_released;

  SELECT
    COALESCE(SUM(public.mcp_goal_available_cents(v_user_id, g.id)::numeric / 100.0), 0),
    COALESCE(SUM(g.target), 0)
  INTO v_goals_saved, v_goals_target
  FROM public.goals g
  WHERE g.user_id = v_user_id AND g.deleted_at IS NULL;

  SELECT
    COALESCE(SUM(CASE WHEN NOT (COALESCE(d.note, '') LIKE '%[yo_debo]%')
      THEN GREATEST(0, d.amount - COALESCE(p.paid, 0)) ELSE 0 END), 0),
    COALESCE(SUM(CASE WHEN COALESCE(d.note, '') LIKE '%[yo_debo]%'
      THEN GREATEST(0, d.amount - COALESCE(p.paid, 0)) ELSE 0 END), 0)
  INTO v_owed_to_me, v_i_owe
  FROM public.debts d
  LEFT JOIN (
    SELECT debt_id, SUM(amount) AS paid
    FROM public.debt_payments
    WHERE user_id = v_user_id AND deleted_at IS NULL
    GROUP BY debt_id
  ) p ON p.debt_id = d.id
  WHERE d.user_id = v_user_id AND d.deleted_at IS NULL;

  RETURN pg_catalog.jsonb_build_object(
    'period', pg_catalog.jsonb_build_object('year', v_year, 'month', v_month),
    'total_balance', pg_catalog.round(v_total_balance, 2),
    'month_income', pg_catalog.round(v_income, 2),
    'month_expenses', pg_catalog.round(v_expenses, 2),
    'month_savings', pg_catalog.round(GREATEST(0, v_savings), 2),
    'month_transfers', pg_catalog.round(v_transfers, 2),
    'month_net_cashflow', pg_catalog.round(v_income - v_expenses - v_savings, 2),
    'transaction_count', v_tx_count,
    'goals_saved_total', pg_catalog.round(v_goals_saved, 2),
    'goals_target_total', pg_catalog.round(v_goals_target, 2),
    'debts_owed_to_me_remaining', pg_catalog.round(v_owed_to_me, 2),
    'debts_i_owe_remaining', pg_catalog.round(v_i_owe, 2),
    'available_liquid', pg_catalog.round(v_available_liquid, 2),
    'investments_total', pg_catalog.round(v_investments_total, 2),
    'credit_cards_used', pg_catalog.round(v_credit_cards_used, 2)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.mcp_get_financial_overview(UUID, INTEGER, INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mcp_get_financial_overview(UUID, INTEGER, INTEGER) TO service_role;

-- 10. Update mcp_create_transaction & mcp_update_transaction with optional goal_meta
CREATE OR REPLACE FUNCTION public.mcp_create_transaction(
  p_grant_id UUID,
  p_idempotency_key TEXT,
  p_type TEXT,
  p_category TEXT,
  p_concept TEXT,
  p_amount NUMERIC,
  p_date TIMESTAMPTZ DEFAULT NULL,
  p_account_id UUID DEFAULT NULL,
  p_transfer_to_account_id UUID DEFAULT NULL,
  p_payment_method TEXT DEFAULT NULL,
  p_note TEXT DEFAULT NULL,
  p_icon JSONB DEFAULT NULL,
  p_external_payee JSONB DEFAULT NULL,
  p_installments JSONB DEFAULT NULL,
  p_is_yield BOOLEAN DEFAULT false,
  p_goal_meta JSONB DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id UUID;
  v_cached JSONB;
  v_method TEXT;
  v_icon JSONB;
  v_payee JSONB;
  v_installments JSONB;
  v_goal_meta JSONB;
  v_acc_type TEXT;
  v_exists BOOLEAN;
  v_tx RECORD;
  v_res JSONB;
BEGIN
  PERFORM pg_catalog.set_config('statement_timeout', '3000ms', true);
  v_user_id := public.mcp_assert_grant_context(p_grant_id, 'mcp:write:transactions', true);
  v_cached := public.mcp_check_idempotency(v_user_id, 'create_transaction', p_idempotency_key);
  IF v_cached IS NOT NULL THEN
    RETURN v_cached;
  END IF;

  IF p_type IS NULL OR p_type NOT IN ('income', 'expense', 'saving', 'transfer') THEN
    RAISE EXCEPTION 'INVALID_TRANSACTION_TYPE';
  END IF;
  IF p_amount IS NULL OR p_amount <= 0 THEN
    RAISE EXCEPTION 'AMOUNT_MUST_BE_POSITIVE';
  END IF;
  IF p_category IS NULL OR pg_catalog.btrim(p_category) = '' THEN
    RAISE EXCEPTION 'TRANSACTION_CATEGORY_REQUIRED';
  END IF;
  IF p_concept IS NULL OR pg_catalog.btrim(p_concept) = '' THEN
    RAISE EXCEPTION 'TRANSACTION_CONCEPT_REQUIRED';
  END IF;

  v_method := COALESCE(p_payment_method, CASE WHEN p_type = 'transfer' THEN 'transfer' ELSE 'cash' END);
  PERFORM public.mcp_validate_payment_method(v_user_id, p_account_id, v_method);

  IF p_account_id IS NOT NULL THEN
    SELECT a.type INTO v_acc_type
    FROM public.accounts a
    WHERE a.id = p_account_id AND a.user_id = v_user_id AND a.deleted_at IS NULL;
  END IF;

  IF p_type = 'transfer' THEN
    IF p_account_id IS NULL OR p_transfer_to_account_id IS NULL OR p_account_id = p_transfer_to_account_id THEN
      RAISE EXCEPTION 'INVALID_TRANSFER_TARGET';
    END IF;
    IF v_acc_type = 'credit_card' THEN
      RAISE EXCEPTION 'CREDIT_CARD_TRANSFER_OUT_NOT_ALLOWED';
    END IF;
    SELECT EXISTS (
      SELECT 1 FROM public.accounts a
      WHERE a.id = p_transfer_to_account_id AND a.user_id = v_user_id AND a.deleted_at IS NULL
    ) INTO v_exists;
    IF NOT v_exists THEN
      RAISE EXCEPTION 'INVALID_TRANSFER_TARGET';
    END IF;
    IF p_external_payee IS NOT NULL AND p_external_payee <> 'null'::jsonb THEN
      RAISE EXCEPTION 'EXTERNAL_PAYEE_NOT_ALLOWED_FOR_TRANSFER';
    END IF;
  ELSE
    IF p_transfer_to_account_id IS NOT NULL THEN
      RAISE EXCEPTION 'INVALID_TRANSFER_TARGET';
    END IF;
    IF p_type = 'saving' AND v_acc_type = 'credit_card' THEN
      RAISE EXCEPTION 'SAVING_NOT_ALLOWED_ON_CREDIT_CARD';
    END IF;
  END IF;

  IF p_installments IS NOT NULL AND p_installments <> 'null'::jsonb THEN
    IF p_type <> 'expense' THEN
      RAISE EXCEPTION 'INSTALLMENTS_REQUIRE_EXPENSE';
    END IF;
    IF v_acc_type IS NOT NULL AND v_acc_type <> 'credit_card' THEN
      RAISE EXCEPTION 'INSTALLMENTS_REQUIRE_CREDIT_CARD';
    END IF;
    v_installments := public.mcp_validate_installment_meta(p_installments);
  END IF;

  IF p_goal_meta IS NOT NULL AND p_goal_meta <> 'null'::jsonb THEN
    IF p_type <> 'expense' THEN
      RAISE EXCEPTION 'GOAL_META_REQUIRES_EXPENSE';
    END IF;
    v_goal_meta := public.mcp_validate_goal_meta(p_goal_meta);
  END IF;

  v_icon := public.mcp_validate_icon(p_icon, NULL);
  v_payee := public.mcp_validate_external_payee(p_external_payee, v_method);

  INSERT INTO public.transactions (
    user_id, type, category, concept, amount, date, note, icon,
    payment_method, account_id, transfer_to_account_id, external_payee,
    installments, is_yield, goal_meta
  )
  VALUES (
    v_user_id,
    p_type,
    LEFT(pg_catalog.btrim(p_category), 60),
    LEFT(pg_catalog.btrim(p_concept), 140),
    pg_catalog.round(p_amount, 2),
    COALESCE(p_date, pg_catalog.now()),
    LEFT(p_note, 500),
    v_icon,
    v_method,
    p_account_id,
    CASE WHEN p_type = 'transfer' THEN p_transfer_to_account_id ELSE NULL END,
    v_payee,
    v_installments,
    COALESCE(p_is_yield, false),
    v_goal_meta
  )
  RETURNING * INTO v_tx;

  v_res := pg_catalog.jsonb_build_object(
    'id', v_tx.id,
    'type', v_tx.type,
    'category', v_tx.category,
    'concept', v_tx.concept,
    'amount', v_tx.amount,
    'date', v_tx.date,
    'note', v_tx.note,
    'icon', v_tx.icon,
    'payment_method', v_tx.payment_method,
    'account_id', v_tx.account_id,
    'transfer_to_account_id', v_tx.transfer_to_account_id,
    'external_payee', v_tx.external_payee,
    'installments', v_tx.installments,
    'is_yield', v_tx.is_yield,
    'goal_meta', v_tx.goal_meta,
    'created_at', v_tx.created_at,
    'updated_at', v_tx.updated_at
  );

  PERFORM public.mcp_save_idempotency(v_user_id, 'create_transaction', p_idempotency_key, v_res);
  RETURN v_res;
END;
$$;

REVOKE ALL ON FUNCTION public.mcp_create_transaction(UUID, TEXT, TEXT, TEXT, TEXT, NUMERIC, TIMESTAMPTZ, UUID, UUID, TEXT, TEXT, JSONB, JSONB, JSONB, BOOLEAN, JSONB) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mcp_create_transaction(UUID, TEXT, TEXT, TEXT, TEXT, NUMERIC, TIMESTAMPTZ, UUID, UUID, TEXT, TEXT, JSONB, JSONB, JSONB, BOOLEAN, JSONB) TO service_role;

CREATE OR REPLACE FUNCTION public.mcp_update_transaction(
  p_grant_id UUID,
  p_idempotency_key TEXT,
  p_transaction_id UUID,
  p_type TEXT DEFAULT NULL,
  p_category TEXT DEFAULT NULL,
  p_concept TEXT DEFAULT NULL,
  p_amount NUMERIC DEFAULT NULL,
  p_date TIMESTAMPTZ DEFAULT NULL,
  p_note TEXT DEFAULT NULL,
  p_icon JSONB DEFAULT NULL,
  p_payment_method TEXT DEFAULT NULL,
  p_account_id UUID DEFAULT NULL,
  p_transfer_to_account_id UUID DEFAULT NULL,
  p_external_payee JSONB DEFAULT NULL,
  p_clear_note BOOLEAN DEFAULT false,
  p_clear_external_payee BOOLEAN DEFAULT false,
  p_clear_icon BOOLEAN DEFAULT false,
  p_installments JSONB DEFAULT NULL,
  p_is_yield BOOLEAN DEFAULT NULL,
  p_clear_installments BOOLEAN DEFAULT false,
  p_goal_meta JSONB DEFAULT NULL,
  p_clear_goal_meta BOOLEAN DEFAULT false
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id UUID;
  v_cached JSONB;
  v_tx RECORD;
  v_type TEXT;
  v_amount NUMERIC;
  v_account_id UUID;
  v_transfer_to UUID;
  v_method TEXT;
  v_note TEXT;
  v_icon JSONB;
  v_payee JSONB;
  v_installments JSONB;
  v_goal_meta JSONB;
  v_is_yield BOOLEAN;
  v_acc_type TEXT;
  v_exists BOOLEAN;
  v_res JSONB;
BEGIN
  PERFORM pg_catalog.set_config('statement_timeout', '3000ms', true);
  v_user_id := public.mcp_assert_grant_context(p_grant_id, 'mcp:write:transactions', true);
  v_cached := public.mcp_check_idempotency(v_user_id, 'update_transaction', p_idempotency_key);
  IF v_cached IS NOT NULL THEN
    RETURN v_cached;
  END IF;

  SELECT * INTO v_tx
  FROM public.transactions t
  WHERE t.id = p_transaction_id AND t.user_id = v_user_id AND t.deleted_at IS NULL
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'TRANSACTION_NOT_FOUND';
  END IF;
  IF v_tx.fixed_id IS NOT NULL THEN
    RAISE EXCEPTION 'SCHEDULED_TX_IMMUTABLE';
  END IF;

  v_type := COALESCE(NULLIF(pg_catalog.btrim(p_type), ''), v_tx.type);
  IF v_type NOT IN ('income', 'expense', 'saving', 'transfer') THEN
    RAISE EXCEPTION 'INVALID_TRANSACTION_TYPE';
  END IF;

  v_amount := COALESCE(p_amount, v_tx.amount);
  IF v_amount IS NULL OR v_amount <= 0 THEN
    RAISE EXCEPTION 'AMOUNT_MUST_BE_POSITIVE';
  END IF;

  v_account_id := COALESCE(p_account_id, v_tx.account_id);
  v_transfer_to := COALESCE(p_transfer_to_account_id, v_tx.transfer_to_account_id);
  v_method := COALESCE(
    p_payment_method,
    CASE WHEN v_type = 'transfer' THEN 'transfer' ELSE v_tx.payment_method END,
    CASE WHEN v_type = 'transfer' THEN 'transfer' ELSE 'cash' END
  );

  IF v_type = 'transfer' THEN
    v_method := 'transfer';
    IF v_account_id IS NULL OR v_transfer_to IS NULL OR v_account_id = v_transfer_to THEN
      RAISE EXCEPTION 'INVALID_TRANSFER_TARGET';
    END IF;
    SELECT EXISTS (
      SELECT 1 FROM public.accounts a
      WHERE a.id = v_transfer_to AND a.user_id = v_user_id AND a.deleted_at IS NULL
    ) INTO v_exists;
    IF NOT v_exists THEN
      RAISE EXCEPTION 'INVALID_TRANSFER_TARGET';
    END IF;
    v_payee := NULL;
  ELSE
    v_transfer_to := NULL;
    IF p_external_payee IS NOT NULL AND p_external_payee <> 'null'::jsonb THEN
      v_payee := public.mcp_validate_external_payee(p_external_payee, v_method);
    ELSIF COALESCE(p_clear_external_payee, false) OR v_method <> 'transfer' THEN
      v_payee := NULL;
    ELSE
      v_payee := v_tx.external_payee;
    END IF;
  END IF;

  PERFORM public.mcp_validate_payment_method(v_user_id, v_account_id, v_method);

  IF v_account_id IS NOT NULL THEN
    SELECT a.type INTO v_acc_type
    FROM public.accounts a
    WHERE a.id = v_account_id AND a.user_id = v_user_id AND a.deleted_at IS NULL;
  END IF;

  IF COALESCE(p_clear_note, false) THEN v_note := NULL;
  ELSIF p_note IS NOT NULL THEN v_note := LEFT(p_note, 500);
  ELSE v_note := v_tx.note; END IF;

  IF COALESCE(p_clear_icon, false) THEN v_icon := NULL;
  ELSIF p_icon IS NOT NULL AND p_icon <> 'null'::jsonb THEN v_icon := public.mcp_validate_icon(p_icon, NULL);
  ELSE v_icon := v_tx.icon; END IF;

  IF COALESCE(p_clear_installments, false) THEN v_installments := NULL;
  ELSIF p_installments IS NOT NULL AND p_installments <> 'null'::jsonb THEN
    IF v_acc_type IS NOT NULL AND v_acc_type <> 'credit_card' THEN RAISE EXCEPTION 'INSTALLMENTS_REQUIRE_CREDIT_CARD'; END IF;
    v_installments := public.mcp_validate_installment_meta(p_installments);
  ELSIF v_type = 'expense' THEN v_installments := v_tx.installments;
  ELSE v_installments := NULL; END IF;

  IF COALESCE(p_clear_goal_meta, false) THEN v_goal_meta := NULL;
  ELSIF p_goal_meta IS NOT NULL AND p_goal_meta <> 'null'::jsonb THEN
    IF v_type <> 'expense' THEN RAISE EXCEPTION 'GOAL_META_REQUIRES_EXPENSE'; END IF;
    v_goal_meta := public.mcp_validate_goal_meta(p_goal_meta);
  ELSIF v_type = 'expense' THEN v_goal_meta := v_tx.goal_meta;
  ELSE v_goal_meta := NULL; END IF;

  v_is_yield := COALESCE(p_is_yield, v_tx.is_yield, false);

  UPDATE public.transactions
  SET type = v_type,
      category = COALESCE(NULLIF(LEFT(pg_catalog.btrim(p_category), 60), ''), category),
      concept = COALESCE(NULLIF(LEFT(pg_catalog.btrim(p_concept), 140), ''), concept),
      amount = pg_catalog.round(v_amount, 2),
      date = COALESCE(p_date, date),
      note = v_note,
      icon = v_icon,
      payment_method = v_method,
      account_id = v_account_id,
      transfer_to_account_id = v_transfer_to,
      external_payee = v_payee,
      installments = v_installments,
      is_yield = v_is_yield,
      goal_meta = v_goal_meta,
      updated_at = pg_catalog.now()
  WHERE id = p_transaction_id AND user_id = v_user_id
  RETURNING * INTO v_tx;

  v_res := pg_catalog.jsonb_build_object(
    'id', v_tx.id,
    'type', v_tx.type,
    'category', v_tx.category,
    'concept', v_tx.concept,
    'amount', v_tx.amount,
    'date', v_tx.date,
    'note', v_tx.note,
    'icon', v_tx.icon,
    'payment_method', v_tx.payment_method,
    'account_id', v_tx.account_id,
    'transfer_to_account_id', v_tx.transfer_to_account_id,
    'external_payee', v_tx.external_payee,
    'installments', v_tx.installments,
    'is_yield', v_tx.is_yield,
    'goal_meta', v_tx.goal_meta,
    'created_at', v_tx.created_at,
    'updated_at', v_tx.updated_at
  );

  PERFORM public.mcp_save_idempotency(v_user_id, 'update_transaction', p_idempotency_key, v_res);
  RETURN v_res;
END;
$$;

REVOKE ALL ON FUNCTION public.mcp_update_transaction(UUID, TEXT, UUID, TEXT, TEXT, TEXT, NUMERIC, TIMESTAMPTZ, TEXT, JSONB, TEXT, UUID, UUID, JSONB, BOOLEAN, BOOLEAN, BOOLEAN, JSONB, BOOLEAN, BOOLEAN, JSONB, BOOLEAN) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mcp_update_transaction(UUID, TEXT, UUID, TEXT, TEXT, TEXT, NUMERIC, TIMESTAMPTZ, TEXT, JSONB, TEXT, UUID, UUID, JSONB, BOOLEAN, BOOLEAN, BOOLEAN, JSONB, BOOLEAN, BOOLEAN, JSONB, BOOLEAN) TO service_role;

-- 11. Dedicated MCP RPC: mcp_spend_goal (records goal-funded expense + optional finalization)
CREATE OR REPLACE FUNCTION public.mcp_spend_goal(
  p_grant_id UUID,
  p_idempotency_key TEXT,
  p_goal_id UUID,
  p_concept TEXT,
  p_amount NUMERIC,
  p_category TEXT DEFAULT 'Compras',
  p_date TIMESTAMPTZ DEFAULT NULL,
  p_account_id UUID DEFAULT NULL,
  p_payment_method TEXT DEFAULT NULL,
  p_note TEXT DEFAULT NULL,
  p_count_in_budget BOOLEAN DEFAULT false,
  p_finalize_after BOOLEAN DEFAULT false,
  p_installments JSONB DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id UUID;
  v_cached JSONB;
  v_goal RECORD;
  v_avail_cents BIGINT;
  v_expense_cents BIGINT;
  v_funded_cents BIGINT;
  v_when TIMESTAMPTZ;
  v_method TEXT;
  v_releases JSONB := '[]'::jsonb;
  v_goal_meta JSONB;
  v_tx RECORD;
  v_res JSONB;
BEGIN
  PERFORM pg_catalog.set_config('statement_timeout', '3000ms', true);
  v_user_id := public.mcp_assert_grant_context(p_grant_id, 'mcp:write:goals', true);
  PERFORM public.mcp_assert_grant_context(p_grant_id, 'mcp:write:transactions', true);
  v_cached := public.mcp_check_idempotency(v_user_id, 'spend_goal', p_idempotency_key);
  IF v_cached IS NOT NULL THEN
    RETURN v_cached;
  END IF;

  IF p_amount IS NULL OR p_amount <= 0 THEN
    RAISE EXCEPTION 'AMOUNT_MUST_BE_POSITIVE';
  END IF;

  SELECT * INTO v_goal
  FROM public.goals g
  WHERE g.id = p_goal_id AND g.user_id = v_user_id AND g.deleted_at IS NULL
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'GOAL_NOT_FOUND';
  END IF;

  v_when := COALESCE(p_date, pg_catalog.now());
  v_method := COALESCE(p_payment_method, 'cash');
  PERFORM public.mcp_validate_payment_method(v_user_id, p_account_id, v_method);

  v_avail_cents := public.mcp_goal_available_cents(v_user_id, p_goal_id);
  v_expense_cents := pg_catalog.round(p_amount * 100)::bigint;
  v_funded_cents := LEAST(v_expense_cents, v_avail_cents);

  IF v_funded_cents > 0 AND p_account_id IS NOT NULL THEN
    v_releases := pg_catalog.jsonb_build_array(
      pg_catalog.jsonb_build_object('accountId', p_account_id, 'cents', v_funded_cents)
    );
  END IF;

  v_goal_meta := pg_catalog.jsonb_build_object(
    'goalId', p_goal_id,
    'fundedCents', v_funded_cents,
    'accountReleases', v_releases
  );
  IF COALESCE(p_count_in_budget, false) IS TRUE THEN
    v_goal_meta := v_goal_meta || pg_catalog.jsonb_build_object('countInBudget', true);
  END IF;

  INSERT INTO public.transactions (
    user_id, type, category, concept, amount, date, note, icon,
    payment_method, account_id, installments, goal_meta
  )
  VALUES (
    v_user_id,
    'expense',
    LEFT(COALESCE(NULLIF(pg_catalog.btrim(p_category), ''), 'Compras'), 60),
    LEFT(COALESCE(NULLIF(pg_catalog.btrim(p_concept), ''), v_goal.name), 140),
    pg_catalog.round(p_amount, 2),
    v_when,
    LEFT(p_note, 500),
    v_goal.icon,
    v_method,
    p_account_id,
    CASE WHEN p_installments IS NOT NULL AND p_installments <> 'null'::jsonb
      THEN public.mcp_validate_installment_meta(p_installments) ELSE NULL END,
    v_goal_meta
  )
  RETURNING * INTO v_tx;

  UPDATE public.goals
  SET achieved_at = COALESCE(achieved_at, v_when),
      finalized_at = CASE WHEN COALESCE(p_finalize_after, false) THEN v_when ELSE finalized_at END,
      updated_at = pg_catalog.now()
  WHERE id = p_goal_id AND user_id = v_user_id;

  v_res := pg_catalog.jsonb_build_object(
    'transaction_id', v_tx.id,
    'goal_id', p_goal_id,
    'amount', v_tx.amount,
    'funded_amount', pg_catalog.round(v_funded_cents::numeric / 100.0, 2),
    'excess_amount', pg_catalog.round(GREATEST(0, v_expense_cents - v_funded_cents)::numeric / 100.0, 2),
    'remaining_in_goal', pg_catalog.round(GREATEST(0, v_avail_cents - v_funded_cents)::numeric / 100.0, 2),
    'finalized', COALESCE(p_finalize_after, false)
  );

  PERFORM public.mcp_save_idempotency(v_user_id, 'spend_goal', p_idempotency_key, v_res);
  RETURN v_res;
END;
$$;

REVOKE ALL ON FUNCTION public.mcp_spend_goal(UUID, TEXT, UUID, TEXT, NUMERIC, TEXT, TIMESTAMPTZ, UUID, TEXT, TEXT, BOOLEAN, BOOLEAN, JSONB) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mcp_spend_goal(UUID, TEXT, UUID, TEXT, NUMERIC, TEXT, TIMESTAMPTZ, UUID, TEXT, TEXT, BOOLEAN, BOOLEAN, JSONB) TO service_role;

-- 12. Dedicated MCP RPC: mcp_finalize_goal (handles surplus return / transfer / none)
CREATE OR REPLACE FUNCTION public.mcp_finalize_goal(
  p_grant_id UUID,
  p_idempotency_key TEXT,
  p_goal_id UUID,
  p_surplus_action TEXT DEFAULT 'none',
  p_surplus_account_id UUID DEFAULT NULL,
  p_target_goal_id UUID DEFAULT NULL,
  p_date TIMESTAMPTZ DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id UUID;
  v_cached JSONB;
  v_goal RECORD;
  v_avail_cents BIGINT;
  v_when TIMESTAMPTZ;
  v_disp JSONB;
  v_disps JSONB;
  v_releases JSONB := '[]'::jsonb;
  v_target_contrib_id UUID;
  v_res JSONB;
BEGIN
  PERFORM pg_catalog.set_config('statement_timeout', '3000ms', true);
  v_user_id := public.mcp_assert_grant_context(p_grant_id, 'mcp:write:goals', true);
  v_cached := public.mcp_check_idempotency(v_user_id, 'finalize_goal', p_idempotency_key);
  IF v_cached IS NOT NULL THEN
    RETURN v_cached;
  END IF;

  IF p_surplus_action NOT IN ('none', 'return_to_account', 'transfer_to_goal') THEN
    RAISE EXCEPTION 'INVALID_SURPLUS_ACTION';
  END IF;

  SELECT * INTO v_goal
  FROM public.goals g
  WHERE g.id = p_goal_id AND g.user_id = v_user_id AND g.deleted_at IS NULL
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'GOAL_NOT_FOUND';
  END IF;

  v_when := COALESCE(p_date, pg_catalog.now());
  v_avail_cents := public.mcp_goal_available_cents(v_user_id, p_goal_id);
  v_disps := CASE WHEN pg_catalog.jsonb_typeof(v_goal.surplus_dispositions) = 'array'
    THEN v_goal.surplus_dispositions ELSE '[]'::jsonb END;

  IF v_avail_cents > 0 AND p_surplus_action = 'return_to_account' THEN
    IF p_surplus_account_id IS NOT NULL THEN
      v_releases := pg_catalog.jsonb_build_array(
        pg_catalog.jsonb_build_object('accountId', p_surplus_account_id, 'cents', v_avail_cents)
      );
    END IF;
    v_disp := pg_catalog.jsonb_build_object(
      'id', pg_catalog.gen_random_uuid(),
      'date', v_when,
      'kind', 'return_to_account',
      'amountCents', v_avail_cents,
      'accountId', p_surplus_account_id,
      'accountReleases', v_releases
    );
    v_disps := v_disps || pg_catalog.jsonb_build_array(v_disp);
  ELSIF v_avail_cents > 0 AND p_surplus_action = 'transfer_to_goal' THEN
    IF p_target_goal_id IS NULL OR p_target_goal_id = p_goal_id THEN
      RAISE EXCEPTION 'INVALID_TARGET_GOAL';
    END IF;
    v_target_contrib_id := pg_catalog.gen_random_uuid();
    v_disp := pg_catalog.jsonb_build_object(
      'id', pg_catalog.gen_random_uuid(),
      'date', v_when,
      'kind', 'transfer_to_goal',
      'amountCents', v_avail_cents,
      'targetGoalId', p_target_goal_id,
      'targetContributionId', v_target_contrib_id
    );
    v_disps := v_disps || pg_catalog.jsonb_build_array(v_disp);

    UPDATE public.goals
    SET saved = COALESCE(saved, 0) + pg_catalog.round(v_avail_cents::numeric / 100.0, 2),
        contributions = COALESCE(contributions, '[]'::jsonb) || pg_catalog.jsonb_build_array(
          pg_catalog.jsonb_build_object(
            'id', v_target_contrib_id,
            'date', v_when,
            'amount', pg_catalog.round(v_avail_cents::numeric / 100.0, 2),
            'sourceGoalId', p_goal_id,
            'alreadyDeductedCents', v_avail_cents
          )
        ),
        updated_at = pg_catalog.now()
    WHERE id = p_target_goal_id AND user_id = v_user_id AND deleted_at IS NULL;
  END IF;

  UPDATE public.goals
  SET achieved_at = COALESCE(achieved_at, v_when),
      finalized_at = v_when,
      surplus_dispositions = v_disps,
      updated_at = pg_catalog.now()
  WHERE id = p_goal_id AND user_id = v_user_id;

  v_res := pg_catalog.jsonb_build_object(
    'goal_id', p_goal_id,
    'finalized_at', v_when,
    'surplus_action', p_surplus_action,
    'surplus_amount', pg_catalog.round(v_avail_cents::numeric / 100.0, 2)
  );

  PERFORM public.mcp_save_idempotency(v_user_id, 'finalize_goal', p_idempotency_key, v_res);
  RETURN v_res;
END;
$$;

REVOKE ALL ON FUNCTION public.mcp_finalize_goal(UUID, TEXT, UUID, TEXT, UUID, UUID, TIMESTAMPTZ) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mcp_finalize_goal(UUID, TEXT, UUID, TEXT, UUID, UUID, TIMESTAMPTZ) TO service_role;
