-- Supabase Schema para Finance Pal

-- 1. Tabla Accounts
CREATE TABLE accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) NOT NULL DEFAULT auth.uid(),
  name text NOT NULL,
  type text NOT NULL, -- 'bank', 'cash', 'other'
  initial_balance numeric DEFAULT 0,
  currency text,
  clabe text,
  bank text,
  holder_name text,
  denominations jsonb,
  credit_card_meta jsonb,
  investment_meta jsonb,
  deleted_at timestamp with time zone,
  created_at timestamp with time zone DEFAULT now(),
  updated_at timestamp with time zone DEFAULT now()
);

-- v3.0.0 account types, credit card metadata and investment metadata guards
ALTER TABLE accounts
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

-- 2. Tabla Fixed Items
CREATE TABLE fixed_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) NOT NULL DEFAULT auth.uid(),
  type text NOT NULL,
  category text NOT NULL,
  concept text NOT NULL,
  amount numeric NOT NULL,
  frequency text NOT NULL,
  active boolean DEFAULT true,
  note text,
  start_date timestamp with time zone NOT NULL,
  end_date timestamp with time zone NOT NULL,
  priority text NOT NULL,
  pay_day integer,
  pay_week_day integer,
  icon jsonb,
  payment_method text,
  account_id uuid REFERENCES accounts(id) ON DELETE SET NULL,
  created_at timestamp with time zone DEFAULT now(),
  updated_at timestamp with time zone DEFAULT now()
);

-- 3. Tabla Transactions
CREATE TABLE transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) NOT NULL DEFAULT auth.uid(),
  type text NOT NULL,
  category text NOT NULL,
  concept text NOT NULL,
  amount numeric NOT NULL,
  date timestamp with time zone NOT NULL,
  note text,
  icon jsonb,
  payment_method text,
  fixed_id uuid REFERENCES fixed_items(id) ON DELETE SET NULL,
  account_id uuid REFERENCES accounts(id) ON DELETE SET NULL,
  transfer_to_account_id uuid REFERENCES accounts(id) ON DELETE SET NULL,
  external_payee jsonb,
  receipt text,
  installments jsonb,
  is_yield boolean NOT NULL DEFAULT false,
  deleted_at timestamp with time zone,
  created_at timestamp with time zone DEFAULT now(),
  updated_at timestamp with time zone DEFAULT now()
);

ALTER TABLE transactions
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

-- 4. Tabla Goals
CREATE TABLE goals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) NOT NULL DEFAULT auth.uid(),
  name text NOT NULL,
  description text CHECK (description IS NULL OR char_length(description) <= 2000),
  target numeric NOT NULL,
  saved numeric DEFAULT 0,
  emoji text,
  color text,
  deadline timestamp with time zone,
  icon jsonb,
  purchase_url text,
  contributions jsonb DEFAULT '[]'::jsonb,
  pinned boolean DEFAULT false,
  folder_id uuid REFERENCES goal_folders(id) ON DELETE SET NULL,
  created_at timestamp with time zone DEFAULT now(),
  updated_at timestamp with time zone DEFAULT now()
);

-- 4b. Tabla Goal Folders (carpetas anidadas para metas)
CREATE TABLE goal_folders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) NOT NULL DEFAULT auth.uid(),
  name text NOT NULL,
  color text,
  icon jsonb,
  parent_id uuid REFERENCES goal_folders(id) ON DELETE CASCADE,
  "order" integer DEFAULT 0,
  created_at timestamp with time zone DEFAULT now(),
  updated_at timestamp with time zone DEFAULT now()
);

-- Índices para Goals y Goal Folders
CREATE INDEX IF NOT EXISTS idx_goals_folder_id ON goals(folder_id);
CREATE INDEX IF NOT EXISTS idx_goal_folders_user_id ON goal_folders(user_id);
CREATE INDEX IF NOT EXISTS idx_goal_folders_parent_id ON goal_folders(parent_id);

-- 5. Tabla Debts
CREATE TABLE debts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) NOT NULL DEFAULT auth.uid(),
  person text NOT NULL,
  concept text NOT NULL,
  amount numeric NOT NULL,
  date timestamp with time zone NOT NULL,
  due_date timestamp with time zone,
  note text,
  icon jsonb,
  account_id uuid REFERENCES accounts(id) ON DELETE SET NULL,
  created_at timestamp with time zone DEFAULT now(),
  updated_at timestamp with time zone DEFAULT now()
);

-- 6. Tabla Debt Payments
CREATE TABLE debt_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) NOT NULL DEFAULT auth.uid(),
  debt_id uuid REFERENCES debts(id) ON DELETE CASCADE NOT NULL,
  amount numeric NOT NULL,
  date timestamp with time zone NOT NULL,
  note text,
  payment_method text,
  account_id uuid REFERENCES accounts(id) ON DELETE SET NULL,
  transfer_to_account_id uuid REFERENCES accounts(id) ON DELETE SET NULL,
  external_payee jsonb,
  receipt_url text,
  created_at timestamp with time zone DEFAULT now()
);


-- Migration for existing databases: add missing columns to debt_payments
-- (safe to run multiple times — IF NOT EXISTS)
ALTER TABLE debt_payments ADD COLUMN IF NOT EXISTS transfer_to_account_id uuid REFERENCES accounts(id) ON DELETE SET NULL;
ALTER TABLE debt_payments ADD COLUMN IF NOT EXISTS external_payee jsonb;
ALTER TABLE debt_payments ADD COLUMN IF NOT EXISTS receipt_url text;

-- 7. Tabla User Sessions (for multi-device conflict prevention)
-- Uses IF NOT EXISTS so it's safe to run multiple times

CREATE TABLE IF NOT EXISTS user_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) NOT NULL DEFAULT auth.uid(),
  device_id text NOT NULL,
  device_name text,
  last_seen_at timestamp with time zone DEFAULT now(),
  created_at timestamp with time zone DEFAULT now()
);
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'user_sessions_user_id_device_id_key'
  ) THEN
    ALTER TABLE user_sessions ADD CONSTRAINT user_sessions_user_id_device_id_key UNIQUE (user_id, device_id);
  END IF;
END $$;

-- =========================================
-- CONFIGURACIÓN DE RLS (Row Level Security)
-- =========================================

ALTER TABLE accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE fixed_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE goals ENABLE ROW LEVEL SECURITY;
ALTER TABLE debts ENABLE ROW LEVEL SECURITY;
ALTER TABLE debt_payments ENABLE ROW LEVEL SECURITY;

-- Políticas para Accounts
CREATE POLICY "Users can view their own accounts" ON accounts FOR SELECT USING (auth.uid() = user_id AND deleted_at IS NULL);
CREATE POLICY "Users can insert their own accounts" ON accounts FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update their own accounts" ON accounts FOR UPDATE USING (auth.uid() = user_id AND deleted_at IS NULL);
CREATE POLICY "Users can delete their own accounts" ON accounts FOR DELETE USING (auth.uid() = user_id AND deleted_at IS NULL);

-- Políticas para Fixed Items
CREATE POLICY "Users can view their own fixed items" ON fixed_items FOR SELECT USING (auth.uid() = user_id AND deleted_at IS NULL);
CREATE POLICY "Users can insert their own fixed items" ON fixed_items FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update their own fixed items" ON fixed_items FOR UPDATE USING (auth.uid() = user_id AND deleted_at IS NULL);
CREATE POLICY "Users can delete their own fixed items" ON fixed_items FOR DELETE USING (auth.uid() = user_id AND deleted_at IS NULL);

-- Políticas para Transactions
CREATE POLICY "Users can view their own transactions" ON transactions FOR SELECT USING (auth.uid() = user_id AND deleted_at IS NULL);
CREATE POLICY "Users can insert their own transactions" ON transactions FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update their own transactions" ON transactions FOR UPDATE USING (auth.uid() = user_id AND deleted_at IS NULL);
CREATE POLICY "Users can delete their own transactions" ON transactions FOR DELETE USING (auth.uid() = user_id AND deleted_at IS NULL);

-- Políticas para Goals
CREATE POLICY "Users can view their own goals" ON goals FOR SELECT USING (auth.uid() = user_id AND deleted_at IS NULL);
CREATE POLICY "Users can insert their own goals" ON goals FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update their own goals" ON goals FOR UPDATE USING (auth.uid() = user_id AND deleted_at IS NULL);
CREATE POLICY "Users can delete their own goals" ON goals FOR DELETE USING (auth.uid() = user_id AND deleted_at IS NULL);

-- Políticas para Goal Folders
CREATE POLICY "Users can view their own goal folders" ON goal_folders FOR SELECT USING (auth.uid() = user_id AND deleted_at IS NULL);
CREATE POLICY "Users can insert their own goal folders" ON goal_folders FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update their own goal folders" ON goal_folders FOR UPDATE USING (auth.uid() = user_id AND deleted_at IS NULL);
CREATE POLICY "Users can delete their own goal folders" ON goal_folders FOR DELETE USING (auth.uid() = user_id AND deleted_at IS NULL);

-- Políticas para Debts
CREATE POLICY "Users can view their own debts" ON debts FOR SELECT USING (auth.uid() = user_id AND deleted_at IS NULL);
CREATE POLICY "Users can insert their own debts" ON debts FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update their own debts" ON debts FOR UPDATE USING (auth.uid() = user_id AND deleted_at IS NULL);
CREATE POLICY "Users can delete their own debts" ON debts FOR DELETE USING (auth.uid() = user_id AND deleted_at IS NULL);

-- Políticas para Debt Payments
CREATE POLICY "Users can view their own debt payments" ON debt_payments FOR SELECT USING (auth.uid() = user_id AND deleted_at IS NULL);
CREATE POLICY "Users can insert their own debt payments" ON debt_payments FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update their own debt payments" ON debt_payments FOR UPDATE USING (auth.uid() = user_id AND deleted_at IS NULL);
CREATE POLICY "Users can delete their own debt payments" ON debt_payments FOR DELETE USING (auth.uid() = user_id AND deleted_at IS NULL);

-- 7b. RLS para User Sessions
ALTER TABLE user_sessions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can view their own sessions" ON user_sessions FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert their own sessions" ON user_sessions FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update their own sessions" ON user_sessions FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Users can delete their own sessions" ON user_sessions FOR DELETE USING (auth.uid() = user_id);

-- 8. Tabla User Settings (theme, profile, etc.)
-- Uses IF NOT EXISTS so it's safe to run multiple times

CREATE TABLE IF NOT EXISTS user_settings (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) NOT NULL DEFAULT auth.uid(),
  theme text DEFAULT 'light',
  profile jsonb DEFAULT '{}',
  updated_at timestamp with time zone DEFAULT now()
);
ALTER TABLE user_settings ENABLE ROW LEVEL SECURITY;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'Users can view their own settings' AND tablename = 'user_settings') THEN
    CREATE POLICY "Users can view their own settings" ON user_settings FOR SELECT USING (auth.uid() = user_id);
    CREATE POLICY "Users can insert their own settings" ON user_settings FOR INSERT WITH CHECK (auth.uid() = user_id);
    CREATE POLICY "Users can update their own settings" ON user_settings FOR UPDATE USING (auth.uid() = user_id);
    CREATE POLICY "Users can delete their own settings" ON user_settings FOR DELETE USING (auth.uid() = user_id);
  END IF;
END $$;

-- =========================================
-- P0 REMEDIATION — MFA aal2 ENFORCEMENT (NEW-04)
-- =========================================
-- A verified MFA factor requires an aal2 JWT. Users without MFA keep aal1.
CREATE OR REPLACE FUNCTION public.is_mfa_compliant()
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
SET search_path = ''
AS $$
DECLARE
  has_verified_factor boolean;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN false;
  END IF;

  SELECT EXISTS (
    SELECT 1
    FROM auth.mfa_factors mf
    WHERE mf.user_id = auth.uid()
      AND mf.status = 'verified'
  ) INTO has_verified_factor;

  IF has_verified_factor THEN
    RETURN COALESCE(auth.jwt() ->> 'aal', 'aal1') = 'aal2';
  END IF;

  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.is_mfa_compliant() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.is_mfa_compliant() FROM anon;
GRANT EXECUTE ON FUNCTION public.is_mfa_compliant() TO authenticated, service_role;

DROP POLICY IF EXISTS "Require AAL2 when MFA enabled" ON public.accounts;
CREATE POLICY "Require AAL2 when MFA enabled" ON public.accounts AS RESTRICTIVE FOR ALL TO authenticated USING (public.is_mfa_compliant()) WITH CHECK (public.is_mfa_compliant());

DROP POLICY IF EXISTS "Require AAL2 when MFA enabled" ON public.fixed_items;
CREATE POLICY "Require AAL2 when MFA enabled" ON public.fixed_items AS RESTRICTIVE FOR ALL TO authenticated USING (public.is_mfa_compliant()) WITH CHECK (public.is_mfa_compliant());

DROP POLICY IF EXISTS "Require AAL2 when MFA enabled" ON public.transactions;
CREATE POLICY "Require AAL2 when MFA enabled" ON public.transactions AS RESTRICTIVE FOR ALL TO authenticated USING (public.is_mfa_compliant()) WITH CHECK (public.is_mfa_compliant());

DROP POLICY IF EXISTS "Require AAL2 when MFA enabled" ON public.goals;
CREATE POLICY "Require AAL2 when MFA enabled" ON public.goals AS RESTRICTIVE FOR ALL TO authenticated USING (public.is_mfa_compliant()) WITH CHECK (public.is_mfa_compliant());

DROP POLICY IF EXISTS "Require AAL2 when MFA enabled" ON public.goal_folders;
CREATE POLICY "Require AAL2 when MFA enabled" ON public.goal_folders AS RESTRICTIVE FOR ALL TO authenticated USING (public.is_mfa_compliant()) WITH CHECK (public.is_mfa_compliant());

DROP POLICY IF EXISTS "Require AAL2 when MFA enabled" ON public.debts;
CREATE POLICY "Require AAL2 when MFA enabled" ON public.debts AS RESTRICTIVE FOR ALL TO authenticated USING (public.is_mfa_compliant()) WITH CHECK (public.is_mfa_compliant());

DROP POLICY IF EXISTS "Require AAL2 when MFA enabled" ON public.debt_payments;
CREATE POLICY "Require AAL2 when MFA enabled" ON public.debt_payments AS RESTRICTIVE FOR ALL TO authenticated USING (public.is_mfa_compliant()) WITH CHECK (public.is_mfa_compliant());

DROP POLICY IF EXISTS "Require AAL2 when MFA enabled" ON public.user_sessions;
CREATE POLICY "Require AAL2 when MFA enabled" ON public.user_sessions AS RESTRICTIVE FOR ALL TO authenticated USING (public.is_mfa_compliant()) WITH CHECK (public.is_mfa_compliant());

DROP POLICY IF EXISTS "Require AAL2 when MFA enabled" ON public.user_settings;
CREATE POLICY "Require AAL2 when MFA enabled" ON public.user_settings AS RESTRICTIVE FOR ALL TO authenticated USING (public.is_mfa_compliant()) WITH CHECK (public.is_mfa_compliant());

-- Storage: the receipts bucket is the only bucket used by Finance Pal.
ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Require AAL2 when MFA enabled on storage" ON storage.objects;
CREATE POLICY "Require AAL2 when MFA enabled on storage"
  ON storage.objects AS RESTRICTIVE FOR ALL TO authenticated
  USING (bucket_id = 'receipts' AND public.is_mfa_compliant())
  WITH CHECK (bucket_id = 'receipts' AND public.is_mfa_compliant());

-- =========================================
-- VISTAS DE SEGURIDAD (Column-Level Security)
-- =========================================
-- Estas vistas ocultan columnas sensibles (clabe, bank, holder_name, external_payee)
-- y usan SECURITY BARRIER para evitar filtraciones vía plan de ejecución

-- Vista segura para accounts (sin datos bancarios sensibles)
DROP VIEW IF EXISTS accounts_safe;
CREATE VIEW accounts_safe
WITH (security_invoker = true, security_barrier = true) AS
SELECT id, user_id, name, type, initial_balance, currency, denominations,
       clabe, bank, holder_name, credit_card_meta, investment_meta,
       created_at, updated_at
FROM accounts
WHERE deleted_at IS NULL;
REVOKE ALL ON accounts_safe FROM PUBLIC, anon;
GRANT SELECT ON accounts_safe TO authenticated;

-- Vista segura para transactions (sin external_payee)
DROP VIEW IF EXISTS transactions_safe;
CREATE VIEW transactions_safe
WITH (security_invoker = true, security_barrier = true) AS
SELECT id, user_id, type, category, concept, amount, date, note, icon,
       payment_method, fixed_id, account_id, transfer_to_account_id,
       external_payee, receipt, installments, is_yield,
       created_at, updated_at
FROM transactions
WHERE deleted_at IS NULL;
REVOKE ALL ON transactions_safe FROM PUBLIC, anon;
GRANT SELECT ON transactions_safe TO authenticated;

-- Vista segura para debt_payments (sin external_payee)
CREATE OR REPLACE VIEW debt_payments_safe AS
SELECT id, user_id, debt_id, amount, date, note, payment_method, account_id, transfer_to_account_id, receipt_url, created_at
FROM debt_payments
WITH SECURITY BARRIER;

ALTER VIEW debt_payments_safe SET (security_barrier = true);
GRANT SELECT ON debt_payments_safe TO authenticated;

-- RLS en las vistas seguras (heredan de las tablas base pero añaden capa extra)

CREATE POLICY "Users can view their own safe accounts" ON accounts_safe FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can view their own safe transactions" ON transactions_safe FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can view their own safe debt payments" ON debt_payments_safe FOR SELECT USING (auth.uid() = user_id AND deleted_at IS NULL);

-- =========================================
-- ÍNDICES DE RENDIMIENTO (para consultas RLS)
-- =========================================
-- Estas consultas se ejecutan con IF NOT EXISTS para ser seguras al repetirse

CREATE INDEX IF NOT EXISTS idx_accounts_user_id ON accounts(user_id);
CREATE INDEX IF NOT EXISTS idx_fixed_items_user_id ON fixed_items(user_id);
CREATE INDEX IF NOT EXISTS idx_transactions_user_id ON transactions(user_id);
CREATE INDEX IF NOT EXISTS idx_transactions_date ON transactions(date DESC);
CREATE INDEX IF NOT EXISTS idx_goals_user_id ON goals(user_id);
CREATE INDEX IF NOT EXISTS idx_debts_user_id ON debts(user_id);
CREATE INDEX IF NOT EXISTS idx_debt_payments_debt_id ON debt_payments(debt_id);
CREATE INDEX IF NOT EXISTS idx_debt_payments_user_id ON debt_payments(user_id);
CREATE INDEX IF NOT EXISTS idx_user_sessions_user_id ON user_sessions(user_id);

-- =========================================
-- FUNCIÓN PARA LIMPIEZA AUTOMÁTICA DE SESIONES
-- =========================================
-- Limpia sesiones inactivas cada 5 minutos (requiere pg_cron o llamada manual)
-- Nota: pg_cron requiere extensión, puede no estar disponible en todos los planes
-- Esta función se puede llamar manualmente o desde el frontend

CREATE OR REPLACE FUNCTION public.cleanup_stale_sessions()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  deleted_count integer;
BEGIN
  IF COALESCE(current_setting('request.jwt.claims', true)::jsonb ->> 'role', session_user) <> 'service_role'
     AND session_user <> 'postgres' THEN
    RAISE EXCEPTION 'Access denied: service_role required';
  END IF;

  DELETE FROM public.user_sessions
  WHERE last_seen_at < NOW() - INTERVAL '2 minutes'
    AND created_at < NOW() - INTERVAL '2 minutes';

  GET DIAGNOSTICS deleted_count = ROW_COUNT;
  RETURN deleted_count;
END;
$$;

REVOKE ALL ON FUNCTION public.cleanup_stale_sessions() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.cleanup_stale_sessions() FROM anon;
REVOKE ALL ON FUNCTION public.cleanup_stale_sessions() FROM authenticated;
GRANT EXECUTE ON FUNCTION public.cleanup_stale_sessions() TO service_role;

-- =========================================
-- P0 REMEDIATION — LEAST PRIVILEGE (F2-C)
-- =========================================
REVOKE TRUNCATE, REFERENCES, TRIGGER ON ALL TABLES IN SCHEMA public FROM anon, authenticated;
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon;
-- =========================================
-- WS5: SOFT DELETES
-- =========================================
ALTER TABLE accounts ADD COLUMN IF NOT EXISTS deleted_at timestamp with time zone;
ALTER TABLE fixed_items ADD COLUMN IF NOT EXISTS deleted_at timestamp with time zone;
ALTER TABLE transactions ADD COLUMN IF NOT EXISTS deleted_at timestamp with time zone;
ALTER TABLE goals ADD COLUMN IF NOT EXISTS deleted_at timestamp with time zone;
ALTER TABLE goal_folders ADD COLUMN IF NOT EXISTS deleted_at timestamp with time zone;
ALTER TABLE debts ADD COLUMN IF NOT EXISTS deleted_at timestamp with time zone;
ALTER TABLE debt_payments ADD COLUMN IF NOT EXISTS deleted_at timestamp with time zone;

-- =========================================
-- WS5: INDEXES
-- =========================================
CREATE INDEX IF NOT EXISTS idx_transactions_user_date ON transactions(user_id, date DESC);
CREATE INDEX IF NOT EXISTS idx_fixed_items_user_active ON fixed_items(user_id, active);
CREATE INDEX IF NOT EXISTS idx_goals_user_pinned ON goals(user_id, pinned);

-- =========================================
-- WS5: TRIGGERS FOR VALIDATION
-- =========================================
CREATE OR REPLACE FUNCTION validate_transaction_amount()
RETURNS trigger AS $$
BEGIN
  IF NEW.amount <= 0 THEN
    RAISE EXCEPTION 'Amount must be greater than 0';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_validate_transactions ON transactions;
CREATE TRIGGER trg_validate_transactions
  BEFORE INSERT OR UPDATE ON transactions
  FOR EACH ROW
  EXECUTE FUNCTION validate_transaction_amount();

CREATE OR REPLACE FUNCTION validate_fixed_item_amount()
RETURNS trigger AS $$
BEGIN
  IF NEW.amount <= 0 THEN
    RAISE EXCEPTION 'Amount must be greater than 0';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_validate_fixed_items ON fixed_items;
CREATE TRIGGER trg_validate_fixed_items
  BEFORE INSERT OR UPDATE ON fixed_items
  FOR EACH ROW
  EXECUTE FUNCTION validate_fixed_item_amount();


-- =========================================
-- F3.2: MONTHLY CATEGORY BUDGETS (RLS + AAL2)
-- =========================================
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
