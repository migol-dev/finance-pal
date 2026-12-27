-- Finance Pal v3.1.1 — Audit fixes for goal redemption SQL/MCP parity (M5 & M6)
-- 1. Helper public.mcp_allocate_goal_releases() reconstructs per-origin-account pools
--    matching src/lib/finance/goal-redemption.ts instead of collapsing to one account.
-- 2. mcp_get_financial_overview() includes goals.surplus_dispositions (kind='return_to_account')
--    dated inside [v_start, v_end) in v_released.
-- 3. mcp_spend_goal() and mcp_finalize_goal() use mcp_allocate_goal_releases().

CREATE OR REPLACE FUNCTION public.mcp_allocate_goal_releases(
  p_user_id UUID,
  p_goal_id UUID,
  p_amount_cents BIGINT,
  p_preferred_account_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_goal RECORD;
  v_buckets JSONB := '{}'::jsonb;
  v_order TEXT[] := ARRAY[]::text[];
  v_contrib JSONB;
  v_disp JSONB;
  v_rel JSONB;
  v_tx_acc UUID;
  v_acc_id TEXT;
  v_delta BIGINT;
  v_cur BIGINT;
  v_take BIGINT;
  v_remaining BIGINT;
  v_visit TEXT[];
  v_releases JSONB := '[]'::jsonb;
  v_exp RECORD;
BEGIN
  IF p_amount_cents IS NULL OR p_amount_cents <= 0 THEN
    RETURN '[]'::jsonb;
  END IF;

  SELECT contributions, surplus_dispositions
  INTO v_goal
  FROM public.goals g
  WHERE g.id = p_goal_id AND g.user_id = p_user_id AND g.deleted_at IS NULL;

  IF NOT FOUND THEN
    RETURN '[]'::jsonb;
  END IF;

  -- 1. Aggregate contributions per origin account
  IF v_goal.contributions IS NOT NULL AND pg_catalog.jsonb_typeof(v_goal.contributions) = 'array' THEN
    FOR v_contrib IN SELECT * FROM pg_catalog.jsonb_array_elements(v_goal.contributions)
    LOOP
      v_acc_id := NULL;
      v_delta := 0;

      IF (v_contrib ->> 'sourceGoalId') IS NOT NULL THEN
        v_delta := GREATEST(0, COALESCE(pg_catalog.round((v_contrib ->> 'alreadyDeductedCents')::numeric)::bigint, 0));
        v_acc_id := NULLIF(pg_catalog.btrim(COALESCE(v_contrib ->> 'accountId', '')), '');
      ELSIF (v_contrib ->> 'txId') IS NOT NULL THEN
        SELECT t.account_id INTO v_tx_acc
        FROM public.transactions t
        WHERE t.id = (v_contrib ->> 'txId')::uuid
          AND t.user_id = p_user_id
          AND t.deleted_at IS NULL;
        v_acc_id := COALESCE(v_tx_acc::text, NULLIF(pg_catalog.btrim(COALESCE(v_contrib ->> 'accountId', '')), ''));
        v_delta := COALESCE(pg_catalog.round((v_contrib ->> 'amount')::numeric * 100)::bigint, 0);
      ELSE
        v_acc_id := NULLIF(pg_catalog.btrim(COALESCE(v_contrib ->> 'accountId', '')), '');
        v_delta := COALESCE(pg_catalog.round((v_contrib ->> 'amount')::numeric * 100)::bigint, 0);
      END IF;

      IF v_acc_id IS NOT NULL AND v_delta <> 0 THEN
        IF NOT (v_buckets ? v_acc_id) THEN
          v_buckets := pg_catalog.jsonb_set(v_buckets, ARRAY[v_acc_id], '0'::jsonb);
          v_order := pg_catalog.array_append(v_order, v_acc_id);
        END IF;
        v_cur := GREATEST(0, COALESCE((v_buckets ->> v_acc_id)::bigint, 0) + v_delta);
        v_buckets := pg_catalog.jsonb_set(v_buckets, ARRAY[v_acc_id], pg_catalog.to_jsonb(v_cur));
      END IF;
    END LOOP;
  END IF;

  -- 2. Subtract previously released cents from goal expenses
  FOR v_exp IN
    SELECT t.goal_meta -> 'accountReleases' AS rels
    FROM public.transactions t
    WHERE t.user_id = p_user_id
      AND t.deleted_at IS NULL
      AND t.type = 'expense'
      AND t.goal_meta IS NOT NULL
      AND (t.goal_meta ->> 'goalId') = p_goal_id::text
      AND pg_catalog.jsonb_typeof(t.goal_meta -> 'accountReleases') = 'array'
  LOOP
    FOR v_rel IN SELECT * FROM pg_catalog.jsonb_array_elements(v_exp.rels)
    LOOP
      v_acc_id := NULLIF(pg_catalog.btrim(COALESCE(v_rel ->> 'accountId', '')), '');
      v_delta := GREATEST(0, COALESCE(pg_catalog.round((v_rel ->> 'cents')::numeric)::bigint, 0));
      IF v_acc_id IS NOT NULL AND v_delta > 0 AND (v_buckets ? v_acc_id) THEN
        v_cur := GREATEST(0, (v_buckets ->> v_acc_id)::bigint - v_delta);
        v_buckets := pg_catalog.jsonb_set(v_buckets, ARRAY[v_acc_id], pg_catalog.to_jsonb(v_cur));
      END IF;
    END LOOP;
  END LOOP;

  -- 3. Subtract previously released cents from surplus dispositions
  IF v_goal.surplus_dispositions IS NOT NULL AND pg_catalog.jsonb_typeof(v_goal.surplus_dispositions) = 'array' THEN
    FOR v_disp IN SELECT * FROM pg_catalog.jsonb_array_elements(v_goal.surplus_dispositions)
    LOOP
      IF pg_catalog.jsonb_typeof(v_disp -> 'accountReleases') = 'array' THEN
        FOR v_rel IN SELECT * FROM pg_catalog.jsonb_array_elements(v_disp -> 'accountReleases')
        LOOP
          v_acc_id := NULLIF(pg_catalog.btrim(COALESCE(v_rel ->> 'accountId', '')), '');
          v_delta := GREATEST(0, COALESCE(pg_catalog.round((v_rel ->> 'cents')::numeric)::bigint, 0));
          IF v_acc_id IS NOT NULL AND v_delta > 0 AND (v_buckets ? v_acc_id) THEN
            v_cur := GREATEST(0, (v_buckets ->> v_acc_id)::bigint - v_delta);
            v_buckets := pg_catalog.jsonb_set(v_buckets, ARRAY[v_acc_id], pg_catalog.to_jsonb(v_cur));
          END IF;
        END LOOP;
      END IF;
    END LOOP;
  END IF;

  -- 4. Allocate preferred account first, then FIFO origin order
  v_remaining := p_amount_cents;
  IF p_preferred_account_id IS NOT NULL AND (p_preferred_account_id::text = ANY(v_order)) THEN
    v_visit := ARRAY[p_preferred_account_id::text];
    FOREACH v_acc_id IN ARRAY v_order
    LOOP
      IF v_acc_id <> p_preferred_account_id::text THEN
        v_visit := pg_catalog.array_append(v_visit, v_acc_id);
      END IF;
    END LOOP;
  ELSE
    v_visit := v_order;
  END IF;

  IF v_visit IS NOT NULL THEN
    FOREACH v_acc_id IN ARRAY v_visit
    LOOP
      EXIT WHEN v_remaining <= 0;
      v_cur := GREATEST(0, COALESCE((v_buckets ->> v_acc_id)::bigint, 0));
      IF v_cur > 0 THEN
        v_take := LEAST(v_cur, v_remaining);
        v_releases := v_releases || pg_catalog.jsonb_build_array(
          pg_catalog.jsonb_build_object('accountId', v_acc_id, 'cents', v_take)
        );
        v_remaining := v_remaining - v_take;
      END IF;
    END LOOP;
  END IF;

  RETURN v_releases;
END;
$$;

REVOKE ALL ON FUNCTION public.mcp_allocate_goal_releases(UUID, UUID, BIGINT, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mcp_allocate_goal_releases(UUID, UUID, BIGINT, UUID) TO service_role;

-- M5: Include surplus_dispositions (return_to_account) inside v_released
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
  v_available_liquid NUMERIC := 0;
  v_investments_total NUMERIC := 0;
  v_credit_cards_used NUMERIC := 0;
  v_income NUMERIC := 0;
  v_expenses NUMERIC := 0;
  v_savings NUMERIC := 0;
  v_released NUMERIC := 0;
  v_released_surplus NUMERIC := 0;
  v_transfers NUMERIC := 0;
  v_tx_count INTEGER := 0;
  v_goals_saved NUMERIC := 0;
  v_goals_target NUMERIC := 0;
  v_owed_to_me NUMERIC := 0;
  v_i_owe NUMERIC := 0;
BEGIN
  PERFORM pg_catalog.set_config('statement_timeout', '3000ms', true);
  v_user_id := public.mcp_assert_grant_context(p_grant_id, 'mcp:read:overview', false);

  v_year := COALESCE(p_year, EXTRACT(YEAR FROM pg_catalog.now())::int);
  v_month := COALESCE(p_month, EXTRACT(MONTH FROM pg_catalog.now())::int);
  IF v_month < 1 OR v_month > 12 THEN
    RAISE EXCEPTION 'INVALID_MONTH';
  END IF;

  v_start := pg_catalog.make_timestamptz(v_year, v_month, 1, 0, 0, 0, 'UTC');
  v_end := v_start + INTERVAL '1 month';

  v_balances := public.mcp_compute_account_balances(v_user_id);

  SELECT
    COALESCE(SUM(CASE WHEN a.type = 'credit_card'
      THEN GREATEST(0, -COALESCE((v_balances ->> a.id::text)::numeric, 0))
      ELSE 0 END), 0),
    COALESCE(SUM(CASE WHEN a.type IN ('cash', 'bank', 'other')
      THEN COALESCE((v_balances ->> a.id::text)::numeric, 0)
      ELSE 0 END), 0),
    COALESCE(SUM(CASE WHEN a.type = 'investment'
      THEN COALESCE((v_balances ->> a.id::text)::numeric, 0)
      ELSE 0 END), 0),
    COALESCE(SUM(COALESCE((v_balances ->> a.id::text)::numeric, 0)), 0)
  INTO v_credit_cards_used, v_available_liquid, v_investments_total, v_total_balance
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

  SELECT COALESCE(SUM((rel ->> 'cents')::numeric) / 100.0, 0)
  INTO v_released_surplus
  FROM public.goals g,
       pg_catalog.jsonb_array_elements(
         CASE WHEN pg_catalog.jsonb_typeof(g.surplus_dispositions) = 'array'
           THEN g.surplus_dispositions ELSE '[]'::jsonb END
       ) disp,
       pg_catalog.jsonb_array_elements(
         CASE WHEN pg_catalog.jsonb_typeof(disp -> 'accountReleases') = 'array'
           THEN disp -> 'accountReleases' ELSE '[]'::jsonb END
       ) rel
  WHERE g.user_id = v_user_id
    AND g.deleted_at IS NULL
    AND (disp ->> 'kind') = 'return_to_account'
    AND NULLIF(disp ->> 'date', '') IS NOT NULL
    AND (disp ->> 'date')::timestamptz >= v_start
    AND (disp ->> 'date')::timestamptz < v_end;

  v_savings := v_savings - (v_released + v_released_surplus);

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

-- M6: Allocate multi-account releases in mcp_spend_goal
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

  IF v_funded_cents > 0 THEN
    v_releases := public.mcp_allocate_goal_releases(v_user_id, p_goal_id, v_funded_cents, p_account_id);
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

-- M6: Allocate multi-account releases in mcp_finalize_goal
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
  v_first_acc_id TEXT;
  v_deducted_sum BIGINT := 0;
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
    v_releases := public.mcp_allocate_goal_releases(v_user_id, p_goal_id, v_avail_cents, p_surplus_account_id);
    SELECT rel ->> 'accountId' INTO v_first_acc_id
    FROM pg_catalog.jsonb_array_elements(v_releases) rel LIMIT 1;

    v_disp := pg_catalog.jsonb_build_object(
      'id', pg_catalog.gen_random_uuid(),
      'date', v_when,
      'kind', 'return_to_account',
      'amountCents', v_avail_cents,
      'accountId', COALESCE(p_surplus_account_id::text, v_first_acc_id),
      'accountReleases', v_releases
    );
    v_disps := v_disps || pg_catalog.jsonb_build_array(v_disp);
  ELSIF v_avail_cents > 0 AND p_surplus_action = 'transfer_to_goal' THEN
    IF p_target_goal_id IS NULL OR p_target_goal_id = p_goal_id THEN
      RAISE EXCEPTION 'INVALID_TARGET_GOAL';
    END IF;
    v_releases := public.mcp_allocate_goal_releases(v_user_id, p_goal_id, v_avail_cents, NULL);
    SELECT
      (SELECT rel ->> 'accountId' FROM pg_catalog.jsonb_array_elements(v_releases) rel LIMIT 1),
      COALESCE(SUM((rel ->> 'cents')::bigint), 0)
    INTO v_first_acc_id, v_deducted_sum
    FROM pg_catalog.jsonb_array_elements(v_releases) rel;

    v_target_contrib_id := pg_catalog.gen_random_uuid();
    v_disp := pg_catalog.jsonb_build_object(
      'id', pg_catalog.gen_random_uuid(),
      'date', v_when,
      'kind', 'transfer_to_goal',
      'amountCents', v_avail_cents,
      'targetGoalId', p_target_goal_id,
      'targetContributionId', v_target_contrib_id,
      'accountReleases', v_releases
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
            'accountId', v_first_acc_id,
            'alreadyDeductedCents', v_deducted_sum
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
