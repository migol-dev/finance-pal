-- ============================================================================
-- Migration: 20261212000000_budgets.sql
-- Purpose: Add monthly category budgets table with strict RLS, MFA AAL2 guard,
--          positive amount bounds, and updated_at trigger.
-- Idempotent: Safe to re-run without side effects.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.budgets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  category text NOT NULL CHECK (char_length(trim(category)) BETWEEN 1 AND 80),
  amount numeric(14,2) NOT NULL CHECK (amount > 0 AND amount <= 1000000000000),
  period text NOT NULL DEFAULT 'monthly' CHECK (period = 'monthly'),
  alert_thresholds integer[] NOT NULL DEFAULT ARRAY[80, 100],
  archived boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_budgets_user_archived
  ON public.budgets (user_id, archived, updated_at DESC);

CREATE UNIQUE INDEX IF NOT EXISTS idx_budgets_user_active_category
  ON public.budgets (user_id, lower(trim(category)))
  WHERE archived = false;

ALTER TABLE public.budgets ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can manage their own budgets" ON public.budgets;
CREATE POLICY "Users can manage their own budgets"
  ON public.budgets
  FOR ALL
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Require AAL2 when MFA enabled" ON public.budgets;
CREATE POLICY "Require AAL2 when MFA enabled"
  ON public.budgets
  AS RESTRICTIVE
  FOR ALL
  TO authenticated
  USING (public.is_mfa_compliant())
  WITH CHECK (public.is_mfa_compliant());

CREATE OR REPLACE FUNCTION public.set_budgets_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_budgets_updated_at ON public.budgets;
CREATE TRIGGER trg_budgets_updated_at
  BEFORE UPDATE ON public.budgets
  FOR EACH ROW
  EXECUTE FUNCTION public.set_budgets_updated_at();
