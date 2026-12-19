-- ============================================================================
-- Migration: 20261219000000_credit_msi_investments.sql
-- Purpose: Credit card metadata, MSI installments, investment metadata and
--          hardened SECURITY INVOKER safe views for Finance Pal v3.0.0.
-- Idempotent: Safe to re-run on PostgreSQL 17 (Supabase Free Tier).
-- ============================================================================

ALTER TABLE public.accounts
  ADD COLUMN IF NOT EXISTS credit_card_meta jsonb,
  ADD COLUMN IF NOT EXISTS investment_meta jsonb;

ALTER TABLE public.accounts
  DROP CONSTRAINT IF EXISTS chk_accounts_type_v3,
  ADD CONSTRAINT chk_accounts_type_v3
    CHECK (type IN ('bank', 'cash', 'credit_card', 'investment', 'other')),
  DROP CONSTRAINT IF EXISTS chk_accounts_credit_card_meta,
  ADD CONSTRAINT chk_accounts_credit_card_meta
    CHECK (
      credit_card_meta IS NULL
      OR (
        jsonb_typeof(credit_card_meta) = 'object'
        AND NOT (credit_card_meta ? 'cardNumber')
        AND NOT (credit_card_meta ? 'pan')
        AND NOT (credit_card_meta ? 'cvv')
        AND (credit_card_meta->>'creditLimit')::numeric > 0
        AND (credit_card_meta->>'cutDay')::integer BETWEEN 1 AND 31
        AND (credit_card_meta->>'dueDay')::integer BETWEEN 1 AND 31
        AND (
          NOT (credit_card_meta ? 'last4')
          OR (credit_card_meta->>'last4') ~ '^[0-9]{4}$'
        )
      )
    ),
  DROP CONSTRAINT IF EXISTS chk_accounts_investment_meta,
  ADD CONSTRAINT chk_accounts_investment_meta
    CHECK (
      investment_meta IS NULL
      OR (
        jsonb_typeof(investment_meta) = 'object'
        AND (investment_meta->>'annualRatePct')::numeric BETWEEN 0 AND 100
        AND (investment_meta->>'liquidity') IN ('instant', 'term')
        AND (investment_meta->>'compounding') IN ('daily', 'monthly', 'at_maturity')
      )
    );

ALTER TABLE public.transactions
  ADD COLUMN IF NOT EXISTS installments jsonb,
  ADD COLUMN IF NOT EXISTS is_yield boolean NOT NULL DEFAULT false;

ALTER TABLE public.transactions
  DROP CONSTRAINT IF EXISTS chk_transactions_installments,
  ADD CONSTRAINT chk_transactions_installments
    CHECK (
      installments IS NULL
      OR (
        jsonb_typeof(installments) = 'object'
        AND (installments->>'months')::integer BETWEEN 2 AND 60
        AND (installments->>'totalAmount')::numeric > 0
        AND (installments->>'firstBillingMonth') ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'
        AND (
          NOT (installments ? 'alreadyPaidCount')
          OR (
            (installments->>'alreadyPaidCount')::integer >= 0
            AND (installments->>'alreadyPaidCount')::integer < (installments->>'months')::integer
          )
        )
      )
    );

-- Recreate views SECURITY BARRIER + security_invoker preserving all columns used by services
DROP VIEW IF EXISTS public.accounts_safe;
CREATE VIEW public.accounts_safe
WITH (security_invoker = true, security_barrier = true) AS
SELECT id, user_id, name, type, initial_balance, currency, denominations,
       clabe, bank, holder_name, credit_card_meta, investment_meta,
       created_at, updated_at
FROM public.accounts
WHERE deleted_at IS NULL;
REVOKE ALL ON public.accounts_safe FROM PUBLIC, anon;
GRANT SELECT ON public.accounts_safe TO authenticated;

DROP VIEW IF EXISTS public.transactions_safe;
CREATE VIEW public.transactions_safe
WITH (security_invoker = true, security_barrier = true) AS
SELECT id, user_id, type, category, concept, amount, date, note, icon,
       payment_method, fixed_id, account_id, transfer_to_account_id,
       external_payee, receipt, installments, is_yield,
       created_at, updated_at
FROM public.transactions
WHERE deleted_at IS NULL;
REVOKE ALL ON public.transactions_safe FROM PUBLIC, anon;
GRANT SELECT ON public.transactions_safe TO authenticated;

-- ============================================================================
-- MCP v3.0.0 — Crédito, MSI e inversiones en RPCs de escritura/lectura
-- Idempotente: elimina las firmas previas antes de redefinir para evitar
-- sobrecargas ambiguas en PostgreSQL 17 (Supabase Free Tier).
-- ============================================================================

DROP FUNCTION IF EXISTS public.mcp_create_account(UUID, TEXT, TEXT, TEXT, TEXT, NUMERIC, TEXT, TEXT, TEXT, JSONB);
DROP FUNCTION IF EXISTS public.mcp_update_account(UUID, TEXT, UUID, TEXT, TEXT, TEXT, NUMERIC, TEXT, TEXT, TEXT, JSONB, BOOLEAN, BOOLEAN, BOOLEAN, BOOLEAN);
DROP FUNCTION IF EXISTS public.mcp_create_transaction(UUID, TEXT, TEXT, TEXT, TEXT, NUMERIC, TIMESTAMPTZ, UUID, UUID, TEXT, TEXT, JSONB, JSONB);
DROP FUNCTION IF EXISTS public.mcp_update_transaction(UUID, TEXT, UUID, TEXT, TEXT, TEXT, NUMERIC, TIMESTAMPTZ, TEXT, JSONB, TEXT, UUID, UUID, JSONB, BOOLEAN, BOOLEAN, BOOLEAN);

CREATE OR REPLACE FUNCTION public.mcp_validate_credit_card_meta(p_meta JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_limit_text TEXT;
  v_cut_text TEXT;
  v_due_text TEXT;
BEGIN
  IF p_meta IS NULL OR p_meta = 'null'::jsonb THEN
    RETURN NULL;
  END IF;

  IF pg_catalog.jsonb_typeof(p_meta) <> 'object' THEN
    RAISE EXCEPTION 'INVALID_CREDIT_CARD_META';
  END IF;

  IF p_meta ? 'cardNumber' OR p_meta ? 'pan' OR p_meta ? 'cvv' THEN
    RAISE EXCEPTION 'SENSITIVE_CARD_DATA_FORBIDDEN';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM pg_catalog.jsonb_object_keys(p_meta) AS k
    WHERE k NOT IN ('creditLimit', 'cutDay', 'dueDay', 'last4')
  ) THEN
    RAISE EXCEPTION 'INVALID_CREDIT_CARD_META';
  END IF;

  IF pg_catalog.jsonb_typeof(p_meta -> 'creditLimit') <> 'number'
     OR pg_catalog.jsonb_typeof(p_meta -> 'cutDay') <> 'number'
     OR pg_catalog.jsonb_typeof(p_meta -> 'dueDay') <> 'number' THEN
    RAISE EXCEPTION 'INVALID_CREDIT_CARD_META';
  END IF;

  v_limit_text := p_meta ->> 'creditLimit';
  v_cut_text := p_meta ->> 'cutDay';
  v_due_text := p_meta ->> 'dueDay';

  IF v_limit_text IS NULL OR v_limit_text !~ '^[0-9]+(\.[0-9]+)?$'
     OR v_cut_text IS NULL OR v_cut_text !~ '^[0-9]+$'
     OR v_due_text IS NULL OR v_due_text !~ '^[0-9]+$' THEN
    RAISE EXCEPTION 'INVALID_CREDIT_CARD_META';
  END IF;

  IF v_limit_text::numeric <= 0 OR v_limit_text::numeric > 1000000000000 THEN
    RAISE EXCEPTION 'INVALID_CREDIT_CARD_META';
  END IF;
  IF v_cut_text::integer < 1 OR v_cut_text::integer > 31
     OR v_due_text::integer < 1 OR v_due_text::integer > 31 THEN
    RAISE EXCEPTION 'INVALID_CREDIT_CARD_META';
  END IF;

  IF p_meta ? 'last4' THEN
    IF pg_catalog.jsonb_typeof(p_meta -> 'last4') <> 'string'
       OR COALESCE(p_meta ->> 'last4', '') !~ '^[0-9]{4}$' THEN
      RAISE EXCEPTION 'INVALID_CREDIT_CARD_META';
    END IF;
  END IF;

  RETURN p_meta;
END;
$$;

REVOKE ALL ON FUNCTION public.mcp_validate_credit_card_meta(JSONB) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mcp_validate_credit_card_meta(JSONB) TO service_role;

CREATE OR REPLACE FUNCTION public.mcp_validate_investment_meta(p_meta JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_rate_text TEXT;
BEGIN
  IF p_meta IS NULL OR p_meta = 'null'::jsonb THEN
    RETURN NULL;
  END IF;

  IF pg_catalog.jsonb_typeof(p_meta) <> 'object' THEN
    RAISE EXCEPTION 'INVALID_INVESTMENT_META';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM pg_catalog.jsonb_object_keys(p_meta) AS k
    WHERE k NOT IN ('annualRatePct', 'liquidity', 'compounding', 'maturityDate', 'lastYieldCreditedAt')
  ) THEN
    RAISE EXCEPTION 'INVALID_INVESTMENT_META';
  END IF;

  IF pg_catalog.jsonb_typeof(p_meta -> 'annualRatePct') <> 'number'
     OR pg_catalog.jsonb_typeof(p_meta -> 'liquidity') <> 'string'
     OR pg_catalog.jsonb_typeof(p_meta -> 'compounding') <> 'string' THEN
    RAISE EXCEPTION 'INVALID_INVESTMENT_META';
  END IF;

  v_rate_text := p_meta ->> 'annualRatePct';
  IF v_rate_text IS NULL OR v_rate_text !~ '^[0-9]+(\.[0-9]+)?$'
     OR v_rate_text::numeric < 0 OR v_rate_text::numeric > 100 THEN
    RAISE EXCEPTION 'INVALID_INVESTMENT_META';
  END IF;

  IF (p_meta ->> 'liquidity') NOT IN ('instant', 'term') THEN
    RAISE EXCEPTION 'INVALID_INVESTMENT_META';
  END IF;
  IF (p_meta ->> 'compounding') NOT IN ('daily', 'monthly', 'at_maturity') THEN
    RAISE EXCEPTION 'INVALID_INVESTMENT_META';
  END IF;

  IF p_meta ? 'maturityDate' THEN
    IF pg_catalog.jsonb_typeof(p_meta -> 'maturityDate') <> 'string'
       OR COALESCE(p_meta ->> 'maturityDate', '') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' THEN
      RAISE EXCEPTION 'INVALID_INVESTMENT_META';
    END IF;
  END IF;

  IF p_meta ? 'lastYieldCreditedAt' THEN
    IF pg_catalog.jsonb_typeof(p_meta -> 'lastYieldCreditedAt') <> 'string'
       OR pg_catalog.char_length(COALESCE(p_meta ->> 'lastYieldCreditedAt', '')) NOT BETWEEN 8 AND 40
       OR COALESCE(p_meta ->> 'lastYieldCreditedAt', '') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}([T ][0-9]{2}:[0-9]{2}(:[0-9]{2}(\.[0-9]+)?)?(Z|[+-][0-9]{2}:[0-9]{2})?)?$' THEN
      RAISE EXCEPTION 'INVALID_INVESTMENT_META';
    END IF;
  END IF;

  RETURN p_meta;
END;
$$;

REVOKE ALL ON FUNCTION public.mcp_validate_investment_meta(JSONB) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mcp_validate_investment_meta(JSONB) TO service_role;

CREATE OR REPLACE FUNCTION public.mcp_validate_installment_meta(p_meta JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_months_text TEXT;
  v_total_text TEXT;
  v_paid_text TEXT;
  v_months INTEGER;
  v_paid INTEGER := 0;
BEGIN
  IF p_meta IS NULL OR p_meta = 'null'::jsonb THEN
    RETURN NULL;
  END IF;

  IF pg_catalog.jsonb_typeof(p_meta) <> 'object' THEN
    RAISE EXCEPTION 'INVALID_INSTALLMENT_META';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM pg_catalog.jsonb_object_keys(p_meta) AS k
    WHERE k NOT IN ('months', 'totalAmount', 'alreadyPaidCount', 'firstBillingMonth', 'settledEarlyAt')
  ) THEN
    RAISE EXCEPTION 'INVALID_INSTALLMENT_META';
  END IF;

  IF pg_catalog.jsonb_typeof(p_meta -> 'months') <> 'number'
     OR pg_catalog.jsonb_typeof(p_meta -> 'totalAmount') <> 'number'
     OR pg_catalog.jsonb_typeof(p_meta -> 'firstBillingMonth') <> 'string' THEN
    RAISE EXCEPTION 'INVALID_INSTALLMENT_META';
  END IF;

  v_months_text := p_meta ->> 'months';
  v_total_text := p_meta ->> 'totalAmount';
  IF v_months_text IS NULL OR v_months_text !~ '^[0-9]+$'
     OR v_total_text IS NULL OR v_total_text !~ '^[0-9]+(\.[0-9]+)?$' THEN
    RAISE EXCEPTION 'INVALID_INSTALLMENT_META';
  END IF;

  v_months := v_months_text::integer;
  IF v_months < 2 OR v_months > 60 THEN
    RAISE EXCEPTION 'INVALID_INSTALLMENT_META';
  END IF;
  IF v_total_text::numeric <= 0 OR v_total_text::numeric > 1000000000000 THEN
    RAISE EXCEPTION 'INVALID_INSTALLMENT_META';
  END IF;

  IF COALESCE(p_meta ->> 'firstBillingMonth', '') !~ '^[0-9]{4}-(0[1-9]|1[0-2])$' THEN
    RAISE EXCEPTION 'INVALID_INSTALLMENT_META';
  END IF;

  IF p_meta ? 'alreadyPaidCount' THEN
    IF pg_catalog.jsonb_typeof(p_meta -> 'alreadyPaidCount') <> 'number'
       OR COALESCE(p_meta ->> 'alreadyPaidCount', '') !~ '^[0-9]+$' THEN
      RAISE EXCEPTION 'INVALID_INSTALLMENT_META';
    END IF;
    v_paid_text := p_meta ->> 'alreadyPaidCount';
    v_paid := v_paid_text::integer;
    IF v_paid < 0 OR v_paid > 59 OR v_paid >= v_months THEN
      RAISE EXCEPTION 'INVALID_INSTALLMENT_META';
    END IF;
  END IF;

  IF p_meta ? 'settledEarlyAt' THEN
    IF pg_catalog.jsonb_typeof(p_meta -> 'settledEarlyAt') <> 'string'
       OR COALESCE(p_meta ->> 'settledEarlyAt', '') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' THEN
      RAISE EXCEPTION 'INVALID_INSTALLMENT_META';
    END IF;
  END IF;

  RETURN p_meta;
END;
$$;

REVOKE ALL ON FUNCTION public.mcp_validate_installment_meta(JSONB) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mcp_validate_installment_meta(JSONB) TO service_role;

-- Update payment-method validator for v3 account types (credit_card -> card, investment -> transfer)
CREATE OR REPLACE FUNCTION public.mcp_validate_payment_method(
  p_user_id UUID,
  p_account_id UUID,
  p_payment_method TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_acc_type TEXT;
BEGIN
  IF p_payment_method NOT IN ('cash', 'transfer', 'card', 'other') THEN
    RAISE EXCEPTION 'INVALID_PAYMENT_METHOD';
  END IF;

  IF p_account_id IS NULL THEN
    RETURN;
  END IF;

  SELECT a.type INTO v_acc_type
  FROM public.accounts a
  WHERE a.id = p_account_id AND a.user_id = p_user_id AND a.deleted_at IS NULL;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'ACCOUNT_NOT_FOUND';
  END IF;

  IF v_acc_type = 'cash' AND p_payment_method <> 'cash' THEN
    RAISE EXCEPTION 'INVALID_PAYMENT_METHOD_FOR_ACCOUNT';
  ELSIF v_acc_type = 'bank' AND p_payment_method NOT IN ('card', 'transfer') THEN
    RAISE EXCEPTION 'INVALID_PAYMENT_METHOD_FOR_ACCOUNT';
  ELSIF v_acc_type = 'credit_card' AND p_payment_method <> 'card' THEN
    RAISE EXCEPTION 'INVALID_PAYMENT_METHOD_FOR_ACCOUNT';
  ELSIF v_acc_type = 'investment' AND p_payment_method <> 'transfer' THEN
    RAISE EXCEPTION 'INVALID_PAYMENT_METHOD_FOR_ACCOUNT';
  ELSIF v_acc_type = 'other' AND p_payment_method NOT IN ('card', 'transfer', 'other') THEN
    RAISE EXCEPTION 'INVALID_PAYMENT_METHOD_FOR_ACCOUNT';
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.mcp_validate_payment_method(UUID, UUID, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mcp_validate_payment_method(UUID, UUID, TEXT) TO service_role;

-- Update account balance helper to match src/lib/finance/transactions.ts computeBalances() v3:
-- excludes credit_card/investment from fallbacks and tracks remaining MSI principal when alreadyPaidCount > 0.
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
    SELECT type, amount, payment_method, account_id, transfer_to_account_id, installments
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
    END IF;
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

-- Integer-cent monthly expense proration helper matching getEffectiveExpenseCentsForMonth()
CREATE OR REPLACE FUNCTION public.mcp_effective_expense_amount(
  p_type TEXT,
  p_amount NUMERIC,
  p_date TIMESTAMPTZ,
  p_installments JSONB,
  p_year INTEGER,
  p_month INTEGER
)
RETURNS NUMERIC
LANGUAGE plpgsql
IMMUTABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_start TIMESTAMPTZ;
  v_end TIMESTAMPTZ;
  v_months INTEGER;
  v_paid_before INTEGER;
  v_total_cents BIGINT;
  v_base BIGINT;
  v_rem BIGINT;
  v_first_ym TEXT;
  v_first_year INTEGER;
  v_first_month INTEGER;
  v_offset INTEGER;
  v_settle_at TEXT;
  v_settle_year INTEGER;
  v_settle_month INTEGER;
  v_settle_offset INTEGER;
  v_idx INTEGER;
  v_cents BIGINT;
BEGIN
  IF p_type <> 'expense' THEN
    RETURN 0;
  END IF;

  IF p_installments IS NULL
     OR pg_catalog.jsonb_typeof(p_installments) <> 'object'
     OR COALESCE((p_installments ->> 'months')::integer, 0) <= 1 THEN
    v_start := pg_catalog.make_timestamptz(p_year, p_month, 1, 0, 0, 0, 'UTC');
    v_end := v_start + INTERVAL '1 month';
    IF p_date >= v_start AND p_date < v_end THEN
      RETURN ABS(COALESCE(p_amount, 0));
    END IF;
    RETURN 0;
  END IF;

  v_months := (p_installments ->> 'months')::integer;
  v_paid_before := LEAST(GREATEST(COALESCE((p_installments ->> 'alreadyPaidCount')::integer, 0), 0), v_months - 1);
  v_total_cents := pg_catalog.round(
    COALESCE(NULLIF((p_installments ->> 'totalAmount')::numeric, 0), ABS(COALESCE(p_amount, 0))) * 100
  )::bigint;
  v_base := v_total_cents / v_months;
  v_rem := v_total_cents - (v_base * v_months);

  v_first_ym := p_installments ->> 'firstBillingMonth';
  IF v_first_ym IS NULL OR v_first_ym !~ '^[0-9]{4}-(0[1-9]|1[0-2])$' THEN
    RETURN 0;
  END IF;
  v_first_year := pg_catalog.split_part(v_first_ym, '-', 1)::integer;
  v_first_month := pg_catalog.split_part(v_first_ym, '-', 2)::integer;
  v_offset := ((p_year - v_first_year) * 12) + (p_month - v_first_month);

  v_settle_at := p_installments ->> 'settledEarlyAt';
  IF v_settle_at IS NOT NULL AND v_settle_at ~ '^[0-9]{4}-(0[1-9]|1[0-2])' THEN
    v_settle_year := pg_catalog.substr(v_settle_at, 1, 4)::integer;
    v_settle_month := pg_catalog.substr(v_settle_at, 6, 2)::integer;
    v_settle_offset := ((v_settle_year - v_first_year) * 12) + (v_settle_month - v_first_month);
    IF v_offset < v_settle_offset THEN
      v_idx := v_paid_before + v_offset;
      IF v_offset < 0 OR v_idx >= v_months THEN
        RETURN 0;
      END IF;
      v_cents := v_base + CASE WHEN v_idx < v_rem THEN 1 ELSE 0 END;
      RETURN v_cents::numeric / 100.0;
    ELSIF v_offset = v_settle_offset AND v_settle_offset >= 0 AND (v_paid_before + v_settle_offset) < v_months THEN
      v_idx := v_paid_before + v_settle_offset;
      v_cents := (v_base * (v_months - v_idx)) + GREATEST(0, v_rem - v_idx);
      RETURN v_cents::numeric / 100.0;
    END IF;
    RETURN 0;
  END IF;

  v_idx := v_paid_before + v_offset;
  IF v_offset < 0 OR v_idx >= v_months THEN
    RETURN 0;
  END IF;
  v_cents := v_base + CASE WHEN v_idx < v_rem THEN 1 ELSE 0 END;
  RETURN v_cents::numeric / 100.0;
END;
$$;

REVOKE ALL ON FUNCTION public.mcp_effective_expense_amount(TEXT, NUMERIC, TIMESTAMPTZ, JSONB, INTEGER, INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mcp_effective_expense_amount(TEXT, NUMERIC, TIMESTAMPTZ, JSONB, INTEGER, INTEGER) TO service_role;

CREATE OR REPLACE FUNCTION public.mcp_create_account(
  p_grant_id UUID,
  p_idempotency_key TEXT,
  p_name TEXT,
  p_type TEXT,
  p_currency TEXT DEFAULT 'MXN',
  p_initial_balance NUMERIC DEFAULT 0,
  p_bank TEXT DEFAULT NULL,
  p_clabe TEXT DEFAULT NULL,
  p_holder_name TEXT DEFAULT NULL,
  p_denominations JSONB DEFAULT NULL,
  p_credit_card_meta JSONB DEFAULT NULL,
  p_investment_meta JSONB DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id UUID;
  v_cached JSONB;
  v_id UUID;
  v_name TEXT;
  v_currency TEXT;
  v_balance NUMERIC;
  v_bank TEXT;
  v_clabe TEXT;
  v_holder_name TEXT;
  v_denoms JSONB;
  v_credit_card_meta JSONB;
  v_investment_meta JSONB;
  v_exists BOOLEAN;
  v_res JSONB;
BEGIN
  PERFORM pg_catalog.set_config('statement_timeout', '3000ms', true);
  v_user_id := public.mcp_assert_grant_context(p_grant_id, 'mcp:write:accounts', true);
  v_cached := public.mcp_check_idempotency(v_user_id, 'create_account', p_idempotency_key);
  IF v_cached IS NOT NULL THEN
    RETURN v_cached;
  END IF;

  IF p_type IS NULL OR p_type NOT IN ('bank', 'cash', 'credit_card', 'investment', 'other') THEN
    RAISE EXCEPTION 'INVALID_ACCOUNT_TYPE';
  END IF;

  v_name := NULLIF(pg_catalog.btrim(p_name), '');
  IF v_name IS NULL THEN
    RAISE EXCEPTION 'ACCOUNT_NAME_REQUIRED';
  END IF;
  IF pg_catalog.char_length(v_name) > 100 THEN
    RAISE EXCEPTION 'ACCOUNT_NAME_TOO_LONG';
  END IF;

  v_currency := pg_catalog.upper(COALESCE(NULLIF(pg_catalog.btrim(p_currency), ''), 'MXN'));
  IF v_currency NOT IN ('MXN', 'USD', 'EUR', 'COP', 'ARS', 'CLP', 'PEN', 'BRL') THEN
    RAISE EXCEPTION 'INVALID_CURRENCY';
  END IF;

  v_balance := pg_catalog.round(COALESCE(p_initial_balance, 0), 2);

  IF p_type = 'cash' THEN
    SELECT EXISTS (
      SELECT 1
      FROM public.accounts a
      WHERE a.user_id = v_user_id
        AND a.type = 'cash'
        AND a.deleted_at IS NULL
    ) INTO v_exists;
    IF v_exists THEN
      RAISE EXCEPTION 'CASH_ACCOUNT_ALREADY_EXISTS';
    END IF;
  END IF;

  v_bank := NULLIF(pg_catalog.btrim(p_bank), '');
  v_clabe := NULLIF(pg_catalog.regexp_replace(pg_catalog.btrim(COALESCE(p_clabe, '')), '[\s-]+', '', 'g'), '');
  v_holder_name := NULLIF(pg_catalog.btrim(p_holder_name), '');

  IF p_type <> 'bank' AND (v_bank IS NOT NULL OR v_clabe IS NOT NULL OR v_holder_name IS NOT NULL) THEN
    RAISE EXCEPTION 'BANK_METADATA_REQUIRES_BANK_ACCOUNT';
  END IF;
  IF p_type = 'bank' THEN
    IF v_bank IS NOT NULL AND pg_catalog.char_length(v_bank) > 100 THEN
      RAISE EXCEPTION 'INVALID_BANK_NAME';
    END IF;
    IF v_holder_name IS NOT NULL AND pg_catalog.char_length(v_holder_name) > 100 THEN
      RAISE EXCEPTION 'INVALID_HOLDER_NAME';
    END IF;
    IF v_clabe IS NOT NULL AND v_clabe !~ '^[0-9]{18}$' THEN
      RAISE EXCEPTION 'INVALID_CLABE';
    END IF;
  END IF;

  IF p_credit_card_meta IS NOT NULL AND p_credit_card_meta <> 'null'::jsonb THEN
    IF p_type <> 'credit_card' THEN
      RAISE EXCEPTION 'CREDIT_CARD_META_REQUIRES_CREDIT_CARD_ACCOUNT';
    END IF;
    v_credit_card_meta := public.mcp_validate_credit_card_meta(p_credit_card_meta);
  END IF;
  IF p_investment_meta IS NOT NULL AND p_investment_meta <> 'null'::jsonb THEN
    IF p_type <> 'investment' THEN
      RAISE EXCEPTION 'INVESTMENT_META_REQUIRES_INVESTMENT_ACCOUNT';
    END IF;
    v_investment_meta := public.mcp_validate_investment_meta(p_investment_meta);
  END IF;

  v_denoms := public.mcp_validate_denominations(p_denominations, p_type, v_balance);
  IF p_type <> 'cash' THEN
    v_denoms := NULL;
  END IF;

  INSERT INTO public.accounts (
    user_id, name, type, currency, initial_balance, bank, clabe, holder_name, denominations,
    credit_card_meta, investment_meta
  )
  VALUES (
    v_user_id, v_name, p_type, v_currency, v_balance, v_bank, v_clabe, v_holder_name, v_denoms,
    v_credit_card_meta, v_investment_meta
  )
  RETURNING id INTO v_id;

  v_res := pg_catalog.jsonb_build_object(
    'id', v_id,
    'name', v_name,
    'type', p_type,
    'currency', v_currency,
    'initial_balance', v_balance,
    'current_balance', v_balance,
    'denominations', COALESCE(v_denoms, '[]'::jsonb),
    'bank', v_bank,
    'clabe', v_clabe,
    'holder_name', v_holder_name,
    'credit_card_meta', v_credit_card_meta,
    'investment_meta', v_investment_meta
  );

  PERFORM public.mcp_save_idempotency(v_user_id, 'create_account', p_idempotency_key, v_res);
  RETURN v_res;
END;
$$;

REVOKE ALL ON FUNCTION public.mcp_create_account(UUID, TEXT, TEXT, TEXT, TEXT, NUMERIC, TEXT, TEXT, TEXT, JSONB, JSONB, JSONB) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mcp_create_account(UUID, TEXT, TEXT, TEXT, TEXT, NUMERIC, TEXT, TEXT, TEXT, JSONB, JSONB, JSONB) TO service_role;

CREATE OR REPLACE FUNCTION public.mcp_update_account(
  p_grant_id UUID,
  p_idempotency_key TEXT,
  p_account_id UUID,
  p_name TEXT DEFAULT NULL,
  p_type TEXT DEFAULT NULL,
  p_currency TEXT DEFAULT NULL,
  p_initial_balance NUMERIC DEFAULT NULL,
  p_bank TEXT DEFAULT NULL,
  p_clabe TEXT DEFAULT NULL,
  p_holder_name TEXT DEFAULT NULL,
  p_denominations JSONB DEFAULT NULL,
  p_clear_bank BOOLEAN DEFAULT false,
  p_clear_clabe BOOLEAN DEFAULT false,
  p_clear_holder_name BOOLEAN DEFAULT false,
  p_clear_denominations BOOLEAN DEFAULT false,
  p_credit_card_meta JSONB DEFAULT NULL,
  p_investment_meta JSONB DEFAULT NULL,
  p_clear_credit_card_meta BOOLEAN DEFAULT false,
  p_clear_investment_meta BOOLEAN DEFAULT false
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id UUID;
  v_cached JSONB;
  v_acc RECORD;
  v_name TEXT;
  v_type TEXT;
  v_currency TEXT;
  v_balance NUMERIC;
  v_bank TEXT;
  v_clabe TEXT;
  v_holder_name TEXT;
  v_denoms JSONB;
  v_credit_card_meta JSONB;
  v_investment_meta JSONB;
  v_exists BOOLEAN;
  v_balances JSONB;
  v_res JSONB;
BEGIN
  PERFORM pg_catalog.set_config('statement_timeout', '3000ms', true);
  v_user_id := public.mcp_assert_grant_context(p_grant_id, 'mcp:write:accounts', true);
  v_cached := public.mcp_check_idempotency(v_user_id, 'update_account', p_idempotency_key);
  IF v_cached IS NOT NULL THEN
    RETURN v_cached;
  END IF;

  SELECT * INTO v_acc
  FROM public.accounts a
  WHERE a.id = p_account_id AND a.user_id = v_user_id AND a.deleted_at IS NULL
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'ACCOUNT_NOT_FOUND';
  END IF;

  v_name := COALESCE(NULLIF(pg_catalog.btrim(p_name), ''), v_acc.name);
  IF pg_catalog.char_length(v_name) > 100 THEN
    RAISE EXCEPTION 'ACCOUNT_NAME_TOO_LONG';
  END IF;

  v_type := COALESCE(NULLIF(pg_catalog.btrim(p_type), ''), v_acc.type);
  IF v_type NOT IN ('bank', 'cash', 'credit_card', 'investment', 'other') THEN
    RAISE EXCEPTION 'INVALID_ACCOUNT_TYPE';
  END IF;

  v_currency := pg_catalog.upper(COALESCE(NULLIF(pg_catalog.btrim(p_currency), ''), v_acc.currency, 'MXN'));
  IF v_currency NOT IN ('MXN', 'USD', 'EUR', 'COP', 'ARS', 'CLP', 'PEN', 'BRL') THEN
    RAISE EXCEPTION 'INVALID_CURRENCY';
  END IF;

  v_balance := pg_catalog.round(COALESCE(p_initial_balance, v_acc.initial_balance, 0), 2);

  IF v_type = 'cash' THEN
    SELECT EXISTS (
      SELECT 1
      FROM public.accounts a
      WHERE a.user_id = v_user_id
        AND a.type = 'cash'
        AND a.deleted_at IS NULL
        AND a.id <> p_account_id
    ) INTO v_exists;
    IF v_exists THEN
      RAISE EXCEPTION 'CASH_ACCOUNT_ALREADY_EXISTS';
    END IF;
  END IF;

  IF v_type = 'bank' THEN
    v_bank := CASE WHEN COALESCE(p_clear_bank, false) THEN NULL
                   ELSE COALESCE(NULLIF(pg_catalog.btrim(p_bank), ''), v_acc.bank) END;
    v_clabe := CASE WHEN COALESCE(p_clear_clabe, false) THEN NULL
                    ELSE COALESCE(
                      NULLIF(pg_catalog.regexp_replace(pg_catalog.btrim(COALESCE(p_clabe, '')), '[\s-]+', '', 'g'), ''),
                      v_acc.clabe
                    ) END;
    v_holder_name := CASE WHEN COALESCE(p_clear_holder_name, false) THEN NULL
                          ELSE COALESCE(NULLIF(pg_catalog.btrim(p_holder_name), ''), v_acc.holder_name) END;

    IF v_bank IS NOT NULL AND pg_catalog.char_length(v_bank) > 100 THEN
      RAISE EXCEPTION 'INVALID_BANK_NAME';
    END IF;
    IF v_holder_name IS NOT NULL AND pg_catalog.char_length(v_holder_name) > 100 THEN
      RAISE EXCEPTION 'INVALID_HOLDER_NAME';
    END IF;
    IF v_clabe IS NOT NULL AND v_clabe !~ '^[0-9]{18}$' THEN
      RAISE EXCEPTION 'INVALID_CLABE';
    END IF;
  ELSE
    IF NOT COALESCE(p_clear_bank, false) AND NULLIF(pg_catalog.btrim(p_bank), '') IS NOT NULL THEN
      RAISE EXCEPTION 'BANK_METADATA_REQUIRES_BANK_ACCOUNT';
    END IF;
    IF NOT COALESCE(p_clear_clabe, false) AND NULLIF(pg_catalog.btrim(p_clabe), '') IS NOT NULL THEN
      RAISE EXCEPTION 'BANK_METADATA_REQUIRES_BANK_ACCOUNT';
    END IF;
    IF NOT COALESCE(p_clear_holder_name, false) AND NULLIF(pg_catalog.btrim(p_holder_name), '') IS NOT NULL THEN
      RAISE EXCEPTION 'BANK_METADATA_REQUIRES_BANK_ACCOUNT';
    END IF;

    v_bank := NULL;
    v_clabe := NULL;
    v_holder_name := NULL;
  END IF;

  IF v_type = 'cash' THEN
    IF COALESCE(p_clear_denominations, false) THEN
      v_denoms := NULL;
    ELSIF p_denominations IS NOT NULL THEN
      v_denoms := public.mcp_validate_denominations(p_denominations, v_type, v_balance);
    ELSE
      v_denoms := CASE WHEN v_acc.denominations IS NOT NULL AND pg_catalog.jsonb_typeof(v_acc.denominations) = 'array' AND pg_catalog.jsonb_array_length(v_acc.denominations) > 0
                       THEN public.mcp_validate_denominations(v_acc.denominations, v_type, v_balance)
                       ELSE v_acc.denominations END;
    END IF;
  ELSE
    IF NOT COALESCE(p_clear_denominations, false) AND p_denominations IS NOT NULL THEN
      RAISE EXCEPTION 'DENOMINATIONS_REQUIRE_CASH_ACCOUNT';
    END IF;
    v_denoms := NULL;
  END IF;

  IF v_type = 'credit_card' THEN
    IF COALESCE(p_clear_credit_card_meta, false) THEN
      v_credit_card_meta := NULL;
    ELSIF p_credit_card_meta IS NOT NULL AND p_credit_card_meta <> 'null'::jsonb THEN
      v_credit_card_meta := public.mcp_validate_credit_card_meta(p_credit_card_meta);
    ELSE
      v_credit_card_meta := v_acc.credit_card_meta;
    END IF;
  ELSE
    IF p_credit_card_meta IS NOT NULL AND p_credit_card_meta <> 'null'::jsonb THEN
      RAISE EXCEPTION 'CREDIT_CARD_META_REQUIRES_CREDIT_CARD_ACCOUNT';
    END IF;
    v_credit_card_meta := NULL;
  END IF;

  IF v_type = 'investment' THEN
    IF COALESCE(p_clear_investment_meta, false) THEN
      v_investment_meta := NULL;
    ELSIF p_investment_meta IS NOT NULL AND p_investment_meta <> 'null'::jsonb THEN
      v_investment_meta := public.mcp_validate_investment_meta(p_investment_meta);
    ELSE
      v_investment_meta := v_acc.investment_meta;
    END IF;
  ELSE
    IF p_investment_meta IS NOT NULL AND p_investment_meta <> 'null'::jsonb THEN
      RAISE EXCEPTION 'INVESTMENT_META_REQUIRES_INVESTMENT_ACCOUNT';
    END IF;
    v_investment_meta := NULL;
  END IF;

  UPDATE public.accounts
  SET name = v_name,
      type = v_type,
      currency = v_currency,
      initial_balance = v_balance,
      bank = v_bank,
      clabe = v_clabe,
      holder_name = v_holder_name,
      denominations = v_denoms,
      credit_card_meta = v_credit_card_meta,
      investment_meta = v_investment_meta,
      updated_at = pg_catalog.now()
  WHERE id = p_account_id AND user_id = v_user_id;

  v_balances := public.mcp_compute_account_balances(v_user_id);
  v_res := pg_catalog.jsonb_build_object(
    'id', p_account_id,
    'name', v_name,
    'type', v_type,
    'currency', v_currency,
    'initial_balance', v_balance,
    'current_balance', COALESCE((v_balances ->> p_account_id::text)::numeric, v_balance),
    'denominations', COALESCE(v_denoms, '[]'::jsonb),
    'bank', v_bank,
    'clabe', v_clabe,
    'holder_name', v_holder_name,
    'credit_card_meta', v_credit_card_meta,
    'investment_meta', v_investment_meta
  );

  PERFORM public.mcp_save_idempotency(v_user_id, 'update_account', p_idempotency_key, v_res);
  RETURN v_res;
END;
$$;

REVOKE ALL ON FUNCTION public.mcp_update_account(UUID, TEXT, UUID, TEXT, TEXT, TEXT, NUMERIC, TEXT, TEXT, TEXT, JSONB, BOOLEAN, BOOLEAN, BOOLEAN, BOOLEAN, JSONB, JSONB, BOOLEAN, BOOLEAN) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mcp_update_account(UUID, TEXT, UUID, TEXT, TEXT, TEXT, NUMERIC, TEXT, TEXT, TEXT, JSONB, BOOLEAN, BOOLEAN, BOOLEAN, BOOLEAN, JSONB, JSONB, BOOLEAN, BOOLEAN) TO service_role;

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
  p_is_yield BOOLEAN DEFAULT false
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

  v_icon := public.mcp_validate_icon(p_icon, NULL);
  v_payee := public.mcp_validate_external_payee(p_external_payee, v_method);

  INSERT INTO public.transactions (
    user_id, type, category, concept, amount, date, note, icon,
    payment_method, account_id, transfer_to_account_id, external_payee,
    installments, is_yield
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
    COALESCE(p_is_yield, false)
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
    'created_at', v_tx.created_at,
    'updated_at', v_tx.updated_at
  );

  PERFORM public.mcp_save_idempotency(v_user_id, 'create_transaction', p_idempotency_key, v_res);
  RETURN v_res;
END;
$$;

REVOKE ALL ON FUNCTION public.mcp_create_transaction(UUID, TEXT, TEXT, TEXT, TEXT, NUMERIC, TIMESTAMPTZ, UUID, UUID, TEXT, TEXT, JSONB, JSONB, JSONB, BOOLEAN) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mcp_create_transaction(UUID, TEXT, TEXT, TEXT, TEXT, NUMERIC, TIMESTAMPTZ, UUID, UUID, TEXT, TEXT, JSONB, JSONB, JSONB, BOOLEAN) TO service_role;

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
  p_clear_installments BOOLEAN DEFAULT false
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

  IF p_installments IS NOT NULL AND p_installments <> 'null'::jsonb AND v_type <> 'expense' THEN
    RAISE EXCEPTION 'INSTALLMENTS_REQUIRE_EXPENSE';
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
    IF p_external_payee IS NOT NULL AND p_external_payee <> 'null'::jsonb THEN
      RAISE EXCEPTION 'EXTERNAL_PAYEE_NOT_ALLOWED_FOR_TRANSFER';
    END IF;
    v_payee := NULL;
  ELSE
    v_transfer_to := NULL;
    IF p_external_payee IS NOT NULL AND p_external_payee <> 'null'::jsonb THEN
      v_payee := public.mcp_validate_external_payee(p_external_payee, v_method);
    ELSIF COALESCE(p_clear_external_payee, false) THEN
      v_payee := NULL;
    ELSIF v_method <> 'transfer' THEN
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

  IF v_type = 'transfer' AND v_acc_type = 'credit_card' THEN
    RAISE EXCEPTION 'CREDIT_CARD_TRANSFER_OUT_NOT_ALLOWED';
  END IF;
  IF v_type = 'saving' AND v_acc_type = 'credit_card' THEN
    RAISE EXCEPTION 'SAVING_NOT_ALLOWED_ON_CREDIT_CARD';
  END IF;

  IF COALESCE(p_clear_note, false) THEN
    v_note := NULL;
  ELSIF p_note IS NOT NULL THEN
    v_note := LEFT(p_note, 500);
  ELSE
    v_note := v_tx.note;
  END IF;

  IF COALESCE(p_clear_icon, false) THEN
    v_icon := NULL;
  ELSIF p_icon IS NOT NULL AND p_icon <> 'null'::jsonb THEN
    v_icon := public.mcp_validate_icon(p_icon, NULL);
  ELSE
    v_icon := v_tx.icon;
  END IF;

  IF COALESCE(p_clear_installments, false) THEN
    v_installments := NULL;
  ELSIF p_installments IS NOT NULL AND p_installments <> 'null'::jsonb THEN
    IF v_acc_type IS NOT NULL AND v_acc_type <> 'credit_card' THEN
      RAISE EXCEPTION 'INSTALLMENTS_REQUIRE_CREDIT_CARD';
    END IF;
    v_installments := public.mcp_validate_installment_meta(p_installments);
  ELSIF v_type = 'expense' THEN
    v_installments := v_tx.installments;
  ELSE
    v_installments := NULL;
  END IF;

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
    'created_at', v_tx.created_at,
    'updated_at', v_tx.updated_at
  );

  PERFORM public.mcp_save_idempotency(v_user_id, 'update_transaction', p_idempotency_key, v_res);
  RETURN v_res;
END;
$$;

REVOKE ALL ON FUNCTION public.mcp_update_transaction(UUID, TEXT, UUID, TEXT, TEXT, TEXT, NUMERIC, TIMESTAMPTZ, TEXT, JSONB, TEXT, UUID, UUID, JSONB, BOOLEAN, BOOLEAN, BOOLEAN, JSONB, BOOLEAN, BOOLEAN) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mcp_update_transaction(UUID, TEXT, UUID, TEXT, TEXT, TEXT, NUMERIC, TIMESTAMPTZ, TEXT, JSONB, TEXT, UUID, UUID, JSONB, BOOLEAN, BOOLEAN, BOOLEAN, JSONB, BOOLEAN, BOOLEAN) TO service_role;

CREATE OR REPLACE FUNCTION public.mcp_list_accounts(p_grant_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id UUID;
  v_balances JSONB;
  v_items JSONB;
BEGIN
  PERFORM pg_catalog.set_config('statement_timeout', '3000ms', true);
  v_user_id := public.mcp_assert_grant_context(p_grant_id, 'mcp:read:accounts', false);
  v_balances := public.mcp_compute_account_balances(v_user_id);

  SELECT COALESCE(
    pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object(
        'id', a.id,
        'name', a.name,
        'type', a.type,
        'currency', COALESCE(a.currency, 'MXN'),
        'initial_balance', COALESCE(a.initial_balance, 0),
        'current_balance', COALESCE((v_balances ->> a.id::text)::numeric, COALESCE(a.initial_balance, 0)),
        'denominations', COALESCE(a.denominations, '[]'::jsonb),
        'bank', a.bank,
        'clabe', a.clabe,
        'holder_name', a.holder_name,
        'credit_card_meta', a.credit_card_meta,
        'investment_meta', a.investment_meta,
        'created_at', a.created_at,
        'updated_at', a.updated_at
      )
      ORDER BY a.created_at ASC, a.id ASC
    ),
    '[]'::jsonb
  )
  INTO v_items
  FROM public.accounts a
  WHERE a.user_id = v_user_id AND a.deleted_at IS NULL;

  RETURN pg_catalog.jsonb_build_object('accounts', v_items, 'count', pg_catalog.jsonb_array_length(v_items));
END;
$$;

REVOKE ALL ON FUNCTION public.mcp_list_accounts(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mcp_list_accounts(UUID) TO service_role;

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
           t.installments, t.is_yield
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
    COALESCE(SUM(CASE WHEN t.date >= v_start AND t.date < v_end AND t.type = 'income' THEN ABS(t.amount) ELSE 0 END), 0),
    COALESCE(SUM(CASE WHEN t.type = 'expense' AND t.transfer_to_account_id IS NULL
      THEN public.mcp_effective_expense_amount(t.type, t.amount, t.date, t.installments, v_year, v_month)
      ELSE 0 END), 0),
    COALESCE(SUM(CASE WHEN t.date >= v_start AND t.date < v_end AND t.type = 'saving' THEN ABS(t.amount) ELSE 0 END), 0),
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

  SELECT COALESCE(SUM(g.saved), 0), COALESCE(SUM(g.target), 0)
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
    'month_savings', pg_catalog.round(v_savings, 2),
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
