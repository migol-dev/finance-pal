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
GRANT SELECT ON public.transactions_safe TO authenticated;
