-- ============================================================================
-- Security remediation SEC-M05-01: harden public.debt_payments_safe view
-- Target: PostgreSQL 17 (Supabase)
-- - Recreate with security_invoker + security_barrier (RLS inherited from base table)
-- - Filter soft-deleted rows
-- - Least-privilege grants (no PUBLIC/anon access)
-- ============================================================================

ALTER TABLE public.debt_payments
  ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;

DROP VIEW IF EXISTS public.debt_payments_safe;

CREATE VIEW public.debt_payments_safe
WITH (security_invoker = true, security_barrier = true) AS
SELECT id, user_id, debt_id, amount, date, note, payment_method,
       account_id, transfer_to_account_id, external_payee, receipt_url,
       receipt_url AS receipt, created_at
FROM public.debt_payments
WHERE deleted_at IS NULL;

REVOKE ALL ON public.debt_payments_safe FROM PUBLIC, anon;
GRANT SELECT ON public.debt_payments_safe TO authenticated;
