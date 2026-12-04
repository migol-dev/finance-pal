-- ============================================================================
-- Finance Pal MCP v2 — Control total de dominio, RPCs completas y papelera
-- Target: PostgreSQL 17 (Supabase)
--
-- Esta migración es 100% idempotente y auto-contenida para las funciones que
-- modifica. No usa SET ROLE / SET LOCAL ROLE (prohibido en PG17). Todas las
-- funciones RPC son SECURITY DEFINER, fijan search_path = '' y quedan
-- ejecutables únicamente por service_role.
--
-- Fase 2 del plan: MV-2.1, MV-2.2 y MV-2.3.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- MV-2.1 — Evolución de tablas, índices y helpers compartidos
-- ----------------------------------------------------------------------------

ALTER TABLE public.goals
  ADD COLUMN IF NOT EXISTS description TEXT;

ALTER TABLE public.goal_folders
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT pg_catalog.now();

UPDATE public.goal_folders
SET updated_at = COALESCE(updated_at, created_at, pg_catalog.now())
WHERE updated_at IS NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_catalog.pg_constraint
    WHERE conname = 'goals_description_length_check'
      AND conrelid = 'public.goals'::regclass
  ) THEN
    ALTER TABLE public.goals
      ADD CONSTRAINT goals_description_length_check
      CHECK (description IS NULL OR char_length(description) <= 2000);
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_accounts_user_active
  ON public.accounts (user_id, created_at) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_transactions_user_date_active
  ON public.transactions (user_id, date DESC, created_at DESC) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_goals_user_folder_active
  ON public.goals (user_id, folder_id) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_goal_folders_user_order_active
  ON public.goal_folders (user_id, "order") WHERE deleted_at IS NULL;

-- Papelera unificada: permitir carpetas de metas en las confirmaciones de borrado.
ALTER TABLE public.mcp_delete_confirmations
  DROP CONSTRAINT IF EXISTS mcp_delete_confirmations_entity_type_check;
ALTER TABLE public.mcp_delete_confirmations
  ADD CONSTRAINT mcp_delete_confirmations_entity_type_check
  CHECK (entity_type IN ('transaction', 'fixed_item', 'goal', 'goal_folder', 'debt', 'debt_payment'));

-- ----------------------------------------------------------------------------
-- Helpers SQL internos (service_role only)
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.mcp_validate_safe_url(
  p_url TEXT,
  p_require_https BOOLEAN DEFAULT false
)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_url TEXT;
  v_match TEXT[];
  v_authority TEXT;
  v_host TEXT;
  v_parts TEXT[];
  v_a INTEGER;
  v_b INTEGER;
  v_c INTEGER;
BEGIN
  IF p_url IS NULL THEN
    RETURN NULL;
  END IF;

  v_url := pg_catalog.btrim(p_url);
  IF v_url = '' THEN
    RETURN NULL;
  END IF;
  IF pg_catalog.char_length(v_url) > 2048 THEN
    RAISE EXCEPTION 'INVALID_URL';
  END IF;

  IF v_url ~ '[[:cntrl:]]' THEN
    RAISE EXCEPTION 'INVALID_URL';
  END IF;

  IF v_url ~* '^(javascript|data|file|ftp|blob|vbscript):' THEN
    RAISE EXCEPTION 'INVALID_URL';
  END IF;

  IF COALESCE(p_require_https, false) THEN
    IF v_url !~* '^https://' THEN
      RAISE EXCEPTION 'URL_MUST_BE_HTTPS';
    END IF;
  ELSE
    IF v_url !~* '^https?://' THEN
      RAISE EXCEPTION 'INVALID_URL';
    END IF;
  END IF;

  v_match := pg_catalog.regexp_match(v_url, '^https?://([^/?#]+)', 'i');
  IF v_match IS NULL OR v_match[1] IS NULL THEN
    RAISE EXCEPTION 'INVALID_URL';
  END IF;

  v_authority := v_match[1];
  IF pg_catalog.strpos(v_authority, '@') > 0 THEN
    RAISE EXCEPTION 'INVALID_URL';
  END IF;

  IF pg_catalog.left(v_authority, 1) = '[' THEN
    v_host := pg_catalog.split_part(pg_catalog.substr(v_authority, 2), ']', 1);
  ELSE
    v_host := pg_catalog.split_part(v_authority, ':', 1);
  END IF;

  IF v_host IS NULL OR v_host = '' THEN
    RAISE EXCEPTION 'INVALID_URL';
  END IF;

  v_host := pg_catalog.lower(pg_catalog.rtrim(v_host, '.'));
  IF v_host = '' THEN
    RAISE EXCEPTION 'INVALID_URL';
  END IF;

  IF v_host = 'localhost'
     OR v_host LIKE '%.localhost'
     OR v_host LIKE '%.local'
     OR v_host LIKE '%.internal'
     OR v_host LIKE '%.home.arpa' THEN
    RAISE EXCEPTION 'INVALID_URL';
  END IF;

  IF v_host ~ '^[0-9]{1,3}(\.[0-9]{1,3}){3}$' THEN
    v_parts := pg_catalog.string_to_array(v_host, '.');
    v_a := v_parts[1]::int;
    v_b := v_parts[2]::int;
    v_c := v_parts[3]::int;

    IF v_a > 255 OR v_b > 255 OR v_c > 255 OR v_parts[4]::int > 255 THEN
      RAISE EXCEPTION 'INVALID_URL';
    END IF;

    IF v_a = 0
       OR v_a = 10
       OR v_a = 127
       OR (v_a = 100 AND v_b BETWEEN 64 AND 127)
       OR (v_a = 169 AND v_b = 254)
       OR (v_a = 172 AND v_b BETWEEN 16 AND 31)
       OR (v_a = 192 AND v_b = 168)
       OR (v_a = 192 AND v_b = 0 AND v_c IN (0, 2))
       OR (v_a = 198 AND v_b IN (18, 19))
       OR (v_a = 198 AND v_b = 51 AND v_c = 100)
       OR (v_a = 203 AND v_b = 0 AND v_c = 113)
       OR v_a >= 224 THEN
      RAISE EXCEPTION 'INVALID_URL';
    END IF;
  ELSIF pg_catalog.strpos(v_host, ':') > 0 THEN
    IF v_host = '::1'
       OR v_host = '::'
       OR v_host ~* '^f[cd]'
       OR v_host ~* '^fe[89ab]'
       OR v_host ~* '^ff'
       OR v_host ~* '^::ffff:(10|127|169\.254|192\.168|172\.(1[6-9]|2[0-9]|3[01]))\.' THEN
      RAISE EXCEPTION 'INVALID_URL';
    END IF;
  ELSE
    -- Los nombres de un solo nivel suelen resolverse mediante search domains.
    IF pg_catalog.strpos(v_host, '.') = 0 THEN
      RAISE EXCEPTION 'INVALID_URL';
    END IF;
  END IF;

  RETURN v_url;
END;
$$;

REVOKE ALL ON FUNCTION public.mcp_validate_safe_url(TEXT, BOOLEAN) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mcp_validate_safe_url(TEXT, BOOLEAN) TO service_role;

CREATE OR REPLACE FUNCTION public.mcp_validate_icon(
  p_icon JSONB,
  p_image_url TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_kind TEXT;
  v_value TEXT;
  v_url TEXT;
BEGIN
  IF p_image_url IS NOT NULL AND pg_catalog.btrim(p_image_url) <> '' THEN
    v_url := public.mcp_validate_safe_url(p_image_url, true);
    RETURN pg_catalog.jsonb_build_object('kind', 'image', 'value', v_url);
  END IF;

  IF p_icon IS NULL OR p_icon = 'null'::jsonb THEN
    RETURN NULL;
  END IF;

  IF pg_catalog.jsonb_typeof(p_icon) <> 'object' THEN
    RAISE EXCEPTION 'INVALID_ICON';
  END IF;

  v_kind := p_icon ->> 'kind';
  v_value := p_icon ->> 'value';

  IF v_kind IS NULL OR v_value IS NULL OR pg_catalog.btrim(v_value) = '' THEN
    RAISE EXCEPTION 'INVALID_ICON';
  END IF;

  IF v_kind = 'icon' THEN
    IF pg_catalog.char_length(v_value) > 40 THEN
      RAISE EXCEPTION 'INVALID_ICON';
    END IF;
  ELSIF v_kind = 'emoji' THEN
    IF pg_catalog.char_length(v_value) > 16 THEN
      RAISE EXCEPTION 'INVALID_ICON';
    END IF;
  ELSIF v_kind = 'image' THEN
    IF pg_catalog.char_length(v_value) > 200000 THEN
      RAISE EXCEPTION 'INVALID_ICON';
    END IF;

    IF v_value ~* '^data:image/(png|jpe?g|webp|gif|avif);base64,' THEN
      IF pg_catalog.char_length(v_value) > 200000
         OR v_value !~* '^data:image/(png|jpe?g|webp|gif|avif);base64,[a-z0-9+/=[:space:]]+$' THEN
        RAISE EXCEPTION 'INVALID_ICON';
      END IF;
    ELSE
      v_value := public.mcp_validate_safe_url(v_value, true);
    END IF;
  ELSE
    RAISE EXCEPTION 'INVALID_ICON';
  END IF;

  RETURN pg_catalog.jsonb_build_object('kind', v_kind, 'value', v_value);
END;
$$;

REVOKE ALL ON FUNCTION public.mcp_validate_icon(JSONB, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mcp_validate_icon(JSONB, TEXT) TO service_role;

CREATE OR REPLACE FUNCTION public.mcp_validate_external_payee(
  p_payee JSONB,
  p_payment_method TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_name TEXT;
  v_bank TEXT;
  v_clabe TEXT;
  v_result JSONB;
BEGIN
  IF p_payee IS NULL OR p_payee = 'null'::jsonb THEN
    RETURN NULL;
  END IF;

  IF pg_catalog.jsonb_typeof(p_payee) <> 'object' THEN
    RAISE EXCEPTION 'INVALID_EXTERNAL_PAYEE';
  END IF;

  IF p_payment_method IS DISTINCT FROM 'transfer' THEN
    RAISE EXCEPTION 'EXTERNAL_PAYEE_REQUIRES_TRANSFER';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM pg_catalog.jsonb_object_keys(p_payee) AS k
    WHERE k NOT IN ('name', 'bank', 'clabe')
  ) THEN
    RAISE EXCEPTION 'INVALID_EXTERNAL_PAYEE';
  END IF;

  v_name := NULLIF(pg_catalog.btrim(COALESCE(p_payee ->> 'name', '')), '');
  v_bank := NULLIF(pg_catalog.btrim(COALESCE(p_payee ->> 'bank', '')), '');
  v_clabe := NULLIF(pg_catalog.regexp_replace(pg_catalog.btrim(COALESCE(p_payee ->> 'clabe', '')), '[\s-]+', '', 'g'), '');

  IF v_name IS NOT NULL AND pg_catalog.char_length(v_name) > 100 THEN
    RAISE EXCEPTION 'INVALID_EXTERNAL_PAYEE';
  END IF;
  IF v_bank IS NOT NULL AND pg_catalog.char_length(v_bank) > 100 THEN
    RAISE EXCEPTION 'INVALID_EXTERNAL_PAYEE';
  END IF;
  IF v_clabe IS NOT NULL AND v_clabe !~ '^([0-9]{4}|[0-9]{18})$' THEN
    RAISE EXCEPTION 'INVALID_CLABE';
  END IF;
  IF v_name IS NULL AND v_bank IS NULL AND v_clabe IS NULL THEN
    RETURN NULL;
  END IF;

  v_result := pg_catalog.jsonb_build_object(
    'name', v_name,
    'bank', v_bank,
    'clabe', v_clabe
  );

  RETURN pg_catalog.jsonb_strip_nulls(v_result);
END;
$$;

REVOKE ALL ON FUNCTION public.mcp_validate_external_payee(JSONB, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mcp_validate_external_payee(JSONB, TEXT) TO service_role;

CREATE OR REPLACE FUNCTION public.mcp_validate_denominations(
  p_denoms JSONB,
  p_type TEXT,
  p_initial_balance NUMERIC DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_item JSONB;
  v_value NUMERIC;
  v_count INTEGER;
  v_kind TEXT;
  v_total NUMERIC := 0;
BEGIN
  IF p_denoms IS NULL OR p_denoms = 'null'::jsonb THEN
    RETURN NULL;
  END IF;

  IF p_type <> 'cash' THEN
    RAISE EXCEPTION 'DENOMINATIONS_REQUIRE_CASH_ACCOUNT';
  END IF;

  IF pg_catalog.jsonb_typeof(p_denoms) <> 'array' THEN
    RAISE EXCEPTION 'INVALID_DENOMINATIONS';
  END IF;

  IF pg_catalog.jsonb_array_length(p_denoms) > 50 THEN
    RAISE EXCEPTION 'INVALID_DENOMINATIONS';
  END IF;

  FOR v_item IN SELECT value FROM pg_catalog.jsonb_array_elements(p_denoms) LOOP
    IF pg_catalog.jsonb_typeof(v_item) <> 'object' THEN
      RAISE EXCEPTION 'INVALID_DENOMINATIONS';
    END IF;

    IF EXISTS (
      SELECT 1
      FROM pg_catalog.jsonb_object_keys(v_item) AS k
      WHERE k NOT IN ('value', 'count', 'kind')
    ) THEN
      RAISE EXCEPTION 'INVALID_DENOMINATIONS';
    END IF;

    IF (v_item ->> 'value') IS NULL OR (v_item ->> 'count') IS NULL THEN
      RAISE EXCEPTION 'INVALID_DENOMINATIONS';
    END IF;
    IF (v_item ->> 'value') !~ '^[0-9]+(\.[0-9]+)?$'
       OR (v_item ->> 'count') !~ '^[0-9]+$' THEN
      RAISE EXCEPTION 'INVALID_DENOMINATIONS';
    END IF;

    v_value := (v_item ->> 'value')::numeric;
    v_count := (v_item ->> 'count')::integer;
    v_kind := NULLIF(v_item ->> 'kind', '');

    IF v_value <= 0 OR v_count < 0 OR v_count > 10000 THEN
      RAISE EXCEPTION 'INVALID_DENOMINATIONS';
    END IF;
    IF v_kind IS NOT NULL AND v_kind NOT IN ('bill', 'coin') THEN
      RAISE EXCEPTION 'INVALID_DENOMINATIONS';
    END IF;

    v_total := v_total + (v_value * v_count);
  END LOOP;

  IF pg_catalog.jsonb_array_length(p_denoms) > 0
     AND p_initial_balance IS NOT NULL
     AND pg_catalog.abs(v_total - pg_catalog.round(p_initial_balance, 2)) > 0.009 THEN
    RAISE EXCEPTION 'DENOMINATIONS_TOTAL_MISMATCH';
  END IF;

  RETURN p_denoms;
END;
$$;

REVOKE ALL ON FUNCTION public.mcp_validate_denominations(JSONB, TEXT, NUMERIC) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mcp_validate_denominations(JSONB, TEXT, NUMERIC) TO service_role;

CREATE OR REPLACE FUNCTION public.mcp_validate_goal_folder_parent(
  p_user_id UUID,
  p_folder_id UUID,
  p_parent_id UUID
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_exists BOOLEAN;
  v_depth INTEGER := 0;
  v_cycle BOOLEAN := false;
BEGIN
  IF p_parent_id IS NULL THEN
    RETURN;
  END IF;

  IF p_folder_id IS NOT NULL AND p_parent_id = p_folder_id THEN
    RAISE EXCEPTION 'GOAL_FOLDER_CYCLE';
  END IF;

  SELECT EXISTS (
    SELECT 1
    FROM public.goal_folders f
    WHERE f.id = p_parent_id
      AND f.user_id = p_user_id
      AND f.deleted_at IS NULL
  ) INTO v_exists;
  IF NOT v_exists THEN
    RAISE EXCEPTION 'GOAL_FOLDER_NOT_FOUND';
  END IF;

  WITH RECURSIVE ancestors AS (
    SELECT f.id, f.parent_id, 1 AS depth
    FROM public.goal_folders f
    WHERE f.id = p_parent_id
      AND f.user_id = p_user_id
      AND f.deleted_at IS NULL
    UNION ALL
    SELECT f.id, f.parent_id, a.depth + 1
    FROM public.goal_folders f
    JOIN ancestors a ON f.id = a.parent_id
    WHERE f.user_id = p_user_id
      AND f.deleted_at IS NULL
      AND a.depth < 21
  )
  SELECT COALESCE(MAX(depth), 0), COALESCE(BOOL_OR(id = p_folder_id), false)
  INTO v_depth, v_cycle
  FROM ancestors;

  IF v_cycle THEN
    RAISE EXCEPTION 'GOAL_FOLDER_CYCLE';
  END IF;
  IF v_depth >= 20 THEN
    RAISE EXCEPTION 'GOAL_FOLDER_DEPTH_EXCEEDED';
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.mcp_validate_goal_folder_parent(UUID, UUID, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mcp_validate_goal_folder_parent(UUID, UUID, UUID) TO service_role;

-- Semántica de limpieza explícita: p_clear_* = true gana sobre un valor nuevo.
-- Se eliminan las firmas antiguas antes de recrear RPCs con parámetros nuevos.
DROP FUNCTION IF EXISTS public.mcp_list_transactions(UUID, TIMESTAMPTZ, TIMESTAMPTZ, TEXT, TEXT, UUID, TEXT, INTEGER, INTEGER);
DROP FUNCTION IF EXISTS public.mcp_get_spending_by_category(UUID, TIMESTAMPTZ, TIMESTAMPTZ);
DROP FUNCTION IF EXISTS public.mcp_create_transaction(UUID, TEXT, TEXT, TEXT, TEXT, NUMERIC, TIMESTAMPTZ, UUID, UUID, TEXT, TEXT);
DROP FUNCTION IF EXISTS public.mcp_update_transaction(UUID, TEXT, UUID, TEXT, TEXT, NUMERIC, TIMESTAMPTZ, TEXT, TEXT);
DROP FUNCTION IF EXISTS public.mcp_create_fixed_item(UUID, TEXT, TEXT, TEXT, TEXT, NUMERIC, TEXT, TEXT, TIMESTAMPTZ, TIMESTAMPTZ, INTEGER, INTEGER, TEXT, UUID, TEXT);
DROP FUNCTION IF EXISTS public.mcp_contribute_goal(UUID, TEXT, UUID, NUMERIC, TIMESTAMPTZ, UUID);
DROP FUNCTION IF EXISTS public.mcp_record_debt_payment(UUID, TEXT, UUID, NUMERIC, TIMESTAMPTZ, UUID, TEXT, TEXT);
DROP FUNCTION IF EXISTS public.mcp_create_goal(UUID, TEXT, TEXT, NUMERIC, NUMERIC, TIMESTAMPTZ, BOOLEAN, TEXT);
DROP FUNCTION IF EXISTS public.mcp_create_debt(UUID, TEXT, TEXT, TEXT, NUMERIC, TEXT, TIMESTAMPTZ, TIMESTAMPTZ, UUID, TEXT);
DROP FUNCTION IF EXISTS public.mcp_prepare_soft_delete(UUID, TEXT, UUID, TEXT);
DROP FUNCTION IF EXISTS public.mcp_confirm_soft_delete(UUID, TEXT, TEXT);
DROP FUNCTION IF EXISTS public.mcp_list_accounts(UUID);
DROP FUNCTION IF EXISTS public.mcp_list_fixed_items(UUID, BOOLEAN);
DROP FUNCTION IF EXISTS public.mcp_list_goals(UUID);
DROP FUNCTION IF EXISTS public.mcp_list_debts(UUID);
DROP FUNCTION IF EXISTS public.mcp_list_goal_folders(UUID);
DROP FUNCTION IF EXISTS public.mcp_list_trash(UUID);
DROP FUNCTION IF EXISTS public.mcp_create_account(UUID, TEXT, TEXT, TEXT, TEXT, NUMERIC, TEXT, TEXT, TEXT, JSONB);
DROP FUNCTION IF EXISTS public.mcp_update_account(UUID, TEXT, UUID, TEXT, TEXT, TEXT, NUMERIC, TEXT, TEXT, TEXT, JSONB, BOOLEAN, BOOLEAN, BOOLEAN, BOOLEAN);
DROP FUNCTION IF EXISTS public.mcp_update_fixed_item(UUID, TEXT, UUID, TEXT, TEXT, TEXT, NUMERIC, TEXT, TEXT, TIMESTAMPTZ, TIMESTAMPTZ, INTEGER, INTEGER, TEXT, UUID, TEXT, JSONB, BOOLEAN, BOOLEAN, BOOLEAN, BOOLEAN, BOOLEAN, BOOLEAN);
DROP FUNCTION IF EXISTS public.mcp_update_goal(UUID, TEXT, UUID, TEXT, TEXT, NUMERIC, NUMERIC, TIMESTAMPTZ, BOOLEAN, TEXT, TEXT, JSONB, TEXT, TEXT, UUID, BOOLEAN, BOOLEAN, BOOLEAN, BOOLEAN, BOOLEAN);
DROP FUNCTION IF EXISTS public.mcp_create_goal_folder(UUID, TEXT, TEXT, TEXT, JSONB, UUID, INTEGER);
DROP FUNCTION IF EXISTS public.mcp_update_goal_folder(UUID, TEXT, UUID, TEXT, TEXT, JSONB, UUID, INTEGER, BOOLEAN, BOOLEAN);
DROP FUNCTION IF EXISTS public.mcp_update_debt(UUID, TEXT, UUID, TEXT, TEXT, NUMERIC, TEXT, TIMESTAMPTZ, TIMESTAMPTZ, UUID, TEXT, JSONB, BOOLEAN, BOOLEAN, BOOLEAN, BOOLEAN);
DROP FUNCTION IF EXISTS public.mcp_update_debt_payment(UUID, TEXT, UUID, NUMERIC, TIMESTAMPTZ, UUID, TEXT, TEXT, UUID, JSONB, BOOLEAN, BOOLEAN, BOOLEAN);
DROP FUNCTION IF EXISTS public.mcp_restore_trash_item(UUID, TEXT, TEXT, UUID);

-- ----------------------------------------------------------------------------
-- MV-2.2 — Lectura completa de cuentas, movimientos, fijos, metas y deudas
-- ----------------------------------------------------------------------------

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
           t.external_payee, t.fixed_id, t.created_at, t.updated_at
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

CREATE OR REPLACE FUNCTION public.mcp_get_spending_by_category(
  p_grant_id UUID,
  p_start_date TIMESTAMPTZ DEFAULT NULL,
  p_end_date TIMESTAMPTZ DEFAULT NULL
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
  v_categories JSONB;
  v_total NUMERIC := 0;
BEGIN
  PERFORM pg_catalog.set_config('statement_timeout', '3000ms', true);
  v_user_id := public.mcp_assert_grant_context(p_grant_id, 'mcp:read:transactions', false);
  v_end := COALESCE(p_end_date, pg_catalog.now());
  v_start := COALESCE(p_start_date, v_end - INTERVAL '30 days');

  IF v_start > v_end OR (v_end - v_start) > INTERVAL '365 days' THEN
    RAISE EXCEPTION 'INVALID_DATE_RANGE';
  END IF;

  SELECT COALESCE(SUM(ABS(t.amount)), 0)
  INTO v_total
  FROM public.transactions t
  WHERE t.user_id = v_user_id
    AND t.deleted_at IS NULL
    AND t.type = 'expense'
    AND t.date >= v_start
    AND t.date <= v_end;

  SELECT COALESCE(
    pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object(
        'category', c.category,
        'total', pg_catalog.round(c.total, 2),
        'count', c.cnt,
        'percentage', CASE WHEN v_total > 0 THEN pg_catalog.round((c.total / v_total) * 100.0, 2) ELSE 0 END
      )
      ORDER BY c.total DESC
    ),
    '[]'::jsonb
  )
  INTO v_categories
  FROM (
    SELECT t.category, SUM(ABS(t.amount)) AS total, COUNT(*)::int AS cnt
    FROM public.transactions t
    WHERE t.user_id = v_user_id
      AND t.deleted_at IS NULL
      AND t.type = 'expense'
      AND t.date >= v_start
      AND t.date <= v_end
    GROUP BY t.category
  ) c;

  RETURN pg_catalog.jsonb_build_object(
    'window', pg_catalog.jsonb_build_object('start_date', v_start, 'end_date', v_end),
    'total_expense', pg_catalog.round(v_total, 2),
    'categories', v_categories
  );
END;
$$;

REVOKE ALL ON FUNCTION public.mcp_get_spending_by_category(UUID, TIMESTAMPTZ, TIMESTAMPTZ) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mcp_get_spending_by_category(UUID, TIMESTAMPTZ, TIMESTAMPTZ) TO service_role;

CREATE OR REPLACE FUNCTION public.mcp_list_fixed_items(
  p_grant_id UUID,
  p_active_only BOOLEAN DEFAULT false
)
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
  v_user_id := public.mcp_assert_grant_context(p_grant_id, 'mcp:read:fixed_items', false);

  SELECT COALESCE(
    pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object(
        'id', f.id,
        'type', f.type,
        'category', f.category,
        'concept', f.concept,
        'amount', f.amount,
        'frequency', f.frequency,
        'monthly_equivalent', pg_catalog.round(public.mcp_fixed_monthly_amount(f.amount, f.frequency, f.active), 2),
        'active', COALESCE(f.active, true),
        'priority', f.priority,
        'pay_day', f.pay_day,
        'pay_week_day', f.pay_week_day,
        'payment_method', f.payment_method,
        'account_id', f.account_id,
        'start_date', f.start_date,
        'end_date', f.end_date,
        'note', f.note,
        'icon', f.icon,
        'created_at', f.created_at,
        'updated_at', f.updated_at
      )
      ORDER BY f.type ASC, f.concept ASC
    ),
    '[]'::jsonb
  )
  INTO v_items
  FROM public.fixed_items f
  WHERE f.user_id = v_user_id
    AND f.deleted_at IS NULL
    AND (NOT COALESCE(p_active_only, false) OR COALESCE(f.active, true) IS TRUE);

  RETURN pg_catalog.jsonb_build_object('fixed_items', v_items, 'count', pg_catalog.jsonb_array_length(v_items));
END;
$$;

REVOKE ALL ON FUNCTION public.mcp_list_fixed_items(UUID, BOOLEAN) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mcp_list_fixed_items(UUID, BOOLEAN) TO service_role;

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
        'remaining', GREATEST(0, g.target - COALESCE(g.saved, 0)),
        'progress_pct', CASE WHEN g.target > 0
          THEN LEAST(100, pg_catalog.round((COALESCE(g.saved, 0) / g.target) * 100.0, 2))
          ELSE 0 END,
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

CREATE OR REPLACE FUNCTION public.mcp_list_goal_folders(p_grant_id UUID)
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
        'id', f.id,
        'name', f.name,
        'color', f.color,
        'icon', f.icon,
        'parent_id', f.parent_id,
        'order', f."order",
        'created_at', f.created_at,
        'updated_at', f.updated_at
      )
      ORDER BY COALESCE(f."order", 0) ASC, f.created_at ASC
    ),
    '[]'::jsonb
  )
  INTO v_items
  FROM public.goal_folders f
  WHERE f.user_id = v_user_id AND f.deleted_at IS NULL;

  RETURN pg_catalog.jsonb_build_object('goal_folders', v_items, 'count', pg_catalog.jsonb_array_length(v_items));
END;
$$;

REVOKE ALL ON FUNCTION public.mcp_list_goal_folders(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mcp_list_goal_folders(UUID) TO service_role;

CREATE OR REPLACE FUNCTION public.mcp_list_debts(p_grant_id UUID)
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
  v_user_id := public.mcp_assert_grant_context(p_grant_id, 'mcp:read:debts', false);

  SELECT COALESCE(
    pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object(
        'id', d.id,
        'person', d.person,
        'concept', d.concept,
        'direction', CASE WHEN COALESCE(d.note, '') LIKE '%[yo_debo]%' THEN 'i_owe' ELSE 'owed_to_me' END,
        'amount', d.amount,
        'paid_amount', COALESCE(p.paid_total, 0),
        'remaining_amount', GREATEST(0, d.amount - COALESCE(p.paid_total, 0)),
        'status', CASE WHEN COALESCE(p.paid_total, 0) >= d.amount THEN 'settled' ELSE 'open' END,
        'date', d.date,
        'due_date', d.due_date,
        'account_id', d.account_id,
        'note', d.note,
        'icon', d.icon,
        'created_at', d.created_at,
        'updated_at', d.updated_at,
        'payments', COALESCE(p.payments_json, '[]'::jsonb)
      )
      ORDER BY d.date DESC
    ),
    '[]'::jsonb
  )
  INTO v_items
  FROM public.debts d
  LEFT JOIN LATERAL (
    SELECT
      COALESCE(SUM(dp.amount), 0) AS paid_total,
      COALESCE(
        pg_catalog.jsonb_agg(
          pg_catalog.jsonb_build_object(
            'id', dp.id,
            'amount', dp.amount,
            'date', dp.date,
            'payment_method', dp.payment_method,
            'account_id', dp.account_id,
            'transfer_to_account_id', dp.transfer_to_account_id,
            'external_payee', dp.external_payee,
            'note', dp.note,
            'created_at', dp.created_at
          )
          ORDER BY dp.date DESC
        ),
        '[]'::jsonb
      ) AS payments_json
    FROM public.debt_payments dp
    WHERE dp.user_id = v_user_id AND dp.debt_id = d.id AND dp.deleted_at IS NULL
  ) p ON true
  WHERE d.user_id = v_user_id AND d.deleted_at IS NULL;

  RETURN pg_catalog.jsonb_build_object('debts', v_items, 'count', pg_catalog.jsonb_array_length(v_items));
END;
$$;

REVOKE ALL ON FUNCTION public.mcp_list_debts(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mcp_list_debts(UUID) TO service_role;

CREATE OR REPLACE FUNCTION public.mcp_list_trash(p_grant_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id UUID;
  v_cutoff TIMESTAMPTZ := pg_catalog.now() - INTERVAL '30 days';
  v_items JSONB;
BEGIN
  PERFORM pg_catalog.set_config('statement_timeout', '3000ms', true);
  v_user_id := public.mcp_assert_grant_context(p_grant_id, 'mcp:delete:soft', false);

  SELECT COALESCE(pg_catalog.jsonb_agg(sub.item ORDER BY sub.sort_at DESC), '[]'::jsonb)
  INTO v_items
  FROM (
    SELECT t.deleted_at AS sort_at, pg_catalog.jsonb_build_object(
      'entity_type', 'transaction',
      'entity_id', t.id,
      'title', t.concept,
      'subtitle', t.category,
      'amount', t.amount,
      'deleted_at', t.deleted_at,
      'purge_at', t.deleted_at + INTERVAL '30 days',
      'days_remaining', GREATEST(0, pg_catalog.ceil(EXTRACT(EPOCH FROM ((t.deleted_at + INTERVAL '30 days') - pg_catalog.now())) / 86400.0)::int)
    ) AS item
    FROM public.transactions t
    WHERE t.user_id = v_user_id AND t.deleted_at IS NOT NULL AND t.deleted_at >= v_cutoff

    UNION ALL

    SELECT f.deleted_at AS sort_at, pg_catalog.jsonb_build_object(
      'entity_type', 'fixed_item',
      'entity_id', f.id,
      'title', f.concept,
      'subtitle', f.category,
      'amount', f.amount,
      'deleted_at', f.deleted_at,
      'purge_at', f.deleted_at + INTERVAL '30 days',
      'days_remaining', GREATEST(0, pg_catalog.ceil(EXTRACT(EPOCH FROM ((f.deleted_at + INTERVAL '30 days') - pg_catalog.now())) / 86400.0)::int)
    ) AS item
    FROM public.fixed_items f
    WHERE f.user_id = v_user_id AND f.deleted_at IS NOT NULL AND f.deleted_at >= v_cutoff

    UNION ALL

    SELECT g.deleted_at AS sort_at, pg_catalog.jsonb_build_object(
      'entity_type', 'goal',
      'entity_id', g.id,
      'title', g.name,
      'subtitle', 'Meta de ahorro',
      'amount', COALESCE(g.saved, 0),
      'deleted_at', g.deleted_at,
      'purge_at', g.deleted_at + INTERVAL '30 days',
      'days_remaining', GREATEST(0, pg_catalog.ceil(EXTRACT(EPOCH FROM ((g.deleted_at + INTERVAL '30 days') - pg_catalog.now())) / 86400.0)::int)
    ) AS item
    FROM public.goals g
    WHERE g.user_id = v_user_id AND g.deleted_at IS NOT NULL AND g.deleted_at >= v_cutoff

    UNION ALL

    SELECT gf.deleted_at AS sort_at, pg_catalog.jsonb_build_object(
      'entity_type', 'goal_folder',
      'entity_id', gf.id,
      'title', gf.name,
      'subtitle', 'Carpeta de metas',
      'amount', NULL,
      'deleted_at', gf.deleted_at,
      'purge_at', gf.deleted_at + INTERVAL '30 days',
      'days_remaining', GREATEST(0, pg_catalog.ceil(EXTRACT(EPOCH FROM ((gf.deleted_at + INTERVAL '30 days') - pg_catalog.now())) / 86400.0)::int)
    ) AS item
    FROM public.goal_folders gf
    WHERE gf.user_id = v_user_id AND gf.deleted_at IS NOT NULL AND gf.deleted_at >= v_cutoff

    UNION ALL

    SELECT d.deleted_at AS sort_at, pg_catalog.jsonb_build_object(
      'entity_type', 'debt',
      'entity_id', d.id,
      'title', d.person || ' — ' || d.concept,
      'subtitle', CASE WHEN COALESCE(d.note, '') LIKE '%[yo_debo]%' THEN 'Deuda por pagar' ELSE 'Deuda por cobrar' END,
      'amount', d.amount,
      'deleted_at', d.deleted_at,
      'purge_at', d.deleted_at + INTERVAL '30 days',
      'days_remaining', GREATEST(0, pg_catalog.ceil(EXTRACT(EPOCH FROM ((d.deleted_at + INTERVAL '30 days') - pg_catalog.now())) / 86400.0)::int)
    ) AS item
    FROM public.debts d
    WHERE d.user_id = v_user_id AND d.deleted_at IS NOT NULL AND d.deleted_at >= v_cutoff

    UNION ALL

    SELECT dp.deleted_at AS sort_at, pg_catalog.jsonb_build_object(
      'entity_type', 'debt_payment',
      'entity_id', dp.id,
      'title', 'Abono (' || COALESCE(d.person, 'Deuda') || ')',
      'subtitle', COALESCE(d.concept, 'Pago de deuda'),
      'amount', dp.amount,
      'deleted_at', dp.deleted_at,
      'purge_at', dp.deleted_at + INTERVAL '30 days',
      'days_remaining', GREATEST(0, pg_catalog.ceil(EXTRACT(EPOCH FROM ((dp.deleted_at + INTERVAL '30 days') - pg_catalog.now())) / 86400.0)::int)
    ) AS item
    FROM public.debt_payments dp
    LEFT JOIN public.debts d ON d.id = dp.debt_id AND d.user_id = v_user_id
    WHERE dp.user_id = v_user_id AND dp.deleted_at IS NOT NULL AND dp.deleted_at >= v_cutoff

    ORDER BY sort_at DESC
    LIMIT 100
  ) sub;

  RETURN pg_catalog.jsonb_build_object('items', v_items, 'count', pg_catalog.jsonb_array_length(v_items));
END;
$$;

REVOKE ALL ON FUNCTION public.mcp_list_trash(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mcp_list_trash(UUID) TO service_role;

-- ----------------------------------------------------------------------------
-- MV-2.2 — Cuentas: edición total, datos bancarios y denominaciones
-- ----------------------------------------------------------------------------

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
  p_denominations JSONB DEFAULT NULL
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
  v_exists BOOLEAN;
  v_res JSONB;
BEGIN
  PERFORM pg_catalog.set_config('statement_timeout', '3000ms', true);
  v_user_id := public.mcp_assert_grant_context(p_grant_id, 'mcp:write:accounts', true);
  v_cached := public.mcp_check_idempotency(v_user_id, 'create_account', p_idempotency_key);
  IF v_cached IS NOT NULL THEN
    RETURN v_cached;
  END IF;

  IF p_type IS NULL OR p_type NOT IN ('bank', 'cash', 'other') THEN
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

  v_denoms := public.mcp_validate_denominations(p_denominations, p_type, v_balance);
  IF p_type <> 'cash' THEN
    v_denoms := NULL;
  END IF;

  INSERT INTO public.accounts (
    user_id, name, type, currency, initial_balance, bank, clabe, holder_name, denominations
  )
  VALUES (
    v_user_id, v_name, p_type, v_currency, v_balance, v_bank, v_clabe, v_holder_name, v_denoms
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
    'holder_name', v_holder_name
  );

  PERFORM public.mcp_save_idempotency(v_user_id, 'create_account', p_idempotency_key, v_res);
  RETURN v_res;
END;
$$;

REVOKE ALL ON FUNCTION public.mcp_create_account(UUID, TEXT, TEXT, TEXT, TEXT, NUMERIC, TEXT, TEXT, TEXT, JSONB) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mcp_create_account(UUID, TEXT, TEXT, TEXT, TEXT, NUMERIC, TEXT, TEXT, TEXT, JSONB) TO service_role;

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
  p_clear_denominations BOOLEAN DEFAULT false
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
  IF v_type NOT IN ('bank', 'cash', 'other') THEN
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

  UPDATE public.accounts
  SET name = v_name,
      type = v_type,
      currency = v_currency,
      initial_balance = v_balance,
      bank = v_bank,
      clabe = v_clabe,
      holder_name = v_holder_name,
      denominations = v_denoms,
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
    'holder_name', v_holder_name
  );

  PERFORM public.mcp_save_idempotency(v_user_id, 'update_account', p_idempotency_key, v_res);
  RETURN v_res;
END;
$$;

REVOKE ALL ON FUNCTION public.mcp_update_account(UUID, TEXT, UUID, TEXT, TEXT, TEXT, NUMERIC, TEXT, TEXT, TEXT, JSONB, BOOLEAN, BOOLEAN, BOOLEAN, BOOLEAN) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mcp_update_account(UUID, TEXT, UUID, TEXT, TEXT, TEXT, NUMERIC, TEXT, TEXT, TEXT, JSONB, BOOLEAN, BOOLEAN, BOOLEAN, BOOLEAN) TO service_role;

-- ----------------------------------------------------------------------------
-- MV-2.2 — Movimientos: iconos, transferencias internas y pagos externos
-- ----------------------------------------------------------------------------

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
  p_external_payee JSONB DEFAULT NULL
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

  IF p_type = 'transfer' THEN
    IF p_account_id IS NULL OR p_transfer_to_account_id IS NULL OR p_account_id = p_transfer_to_account_id THEN
      RAISE EXCEPTION 'INVALID_TRANSFER_TARGET';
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
  END IF;

  v_icon := public.mcp_validate_icon(p_icon, NULL);
  v_payee := public.mcp_validate_external_payee(p_external_payee, v_method);

  INSERT INTO public.transactions (
    user_id, type, category, concept, amount, date, note, icon,
    payment_method, account_id, transfer_to_account_id, external_payee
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
    v_payee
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
    'created_at', v_tx.created_at,
    'updated_at', v_tx.updated_at
  );

  PERFORM public.mcp_save_idempotency(v_user_id, 'create_transaction', p_idempotency_key, v_res);
  RETURN v_res;
END;
$$;

REVOKE ALL ON FUNCTION public.mcp_create_transaction(UUID, TEXT, TEXT, TEXT, TEXT, NUMERIC, TIMESTAMPTZ, UUID, UUID, TEXT, TEXT, JSONB, JSONB) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mcp_create_transaction(UUID, TEXT, TEXT, TEXT, TEXT, NUMERIC, TIMESTAMPTZ, UUID, UUID, TEXT, TEXT, JSONB, JSONB) TO service_role;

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
  p_clear_icon BOOLEAN DEFAULT false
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
    'created_at', v_tx.created_at,
    'updated_at', v_tx.updated_at
  );

  PERFORM public.mcp_save_idempotency(v_user_id, 'update_transaction', p_idempotency_key, v_res);
  RETURN v_res;
END;
$$;

REVOKE ALL ON FUNCTION public.mcp_update_transaction(UUID, TEXT, UUID, TEXT, TEXT, TEXT, NUMERIC, TIMESTAMPTZ, TEXT, JSONB, TEXT, UUID, UUID, JSONB, BOOLEAN, BOOLEAN, BOOLEAN) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mcp_update_transaction(UUID, TEXT, UUID, TEXT, TEXT, TEXT, NUMERIC, TIMESTAMPTZ, TEXT, JSONB, TEXT, UUID, UUID, JSONB, BOOLEAN, BOOLEAN, BOOLEAN) TO service_role;

-- ----------------------------------------------------------------------------
-- MV-2.2 — Fijos: edición total, icono, estado y revalidación por frecuencia
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.mcp_create_fixed_item(
  p_grant_id UUID,
  p_idempotency_key TEXT,
  p_type TEXT,
  p_category TEXT,
  p_concept TEXT,
  p_amount NUMERIC,
  p_frequency TEXT,
  p_priority TEXT DEFAULT 'medium',
  p_start_date TIMESTAMPTZ DEFAULT NULL,
  p_end_date TIMESTAMPTZ DEFAULT NULL,
  p_pay_day INTEGER DEFAULT NULL,
  p_pay_week_day INTEGER DEFAULT NULL,
  p_payment_method TEXT DEFAULT NULL,
  p_account_id UUID DEFAULT NULL,
  p_note TEXT DEFAULT NULL,
  p_icon JSONB DEFAULT NULL,
  p_active BOOLEAN DEFAULT true
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id UUID;
  v_cached JSONB;
  v_start TIMESTAMPTZ;
  v_end TIMESTAMPTZ;
  v_method TEXT;
  v_icon JSONB;
  v_fixed RECORD;
  v_res JSONB;
BEGIN
  PERFORM pg_catalog.set_config('statement_timeout', '3000ms', true);
  v_user_id := public.mcp_assert_grant_context(p_grant_id, 'mcp:write:fixed_items', true);
  v_cached := public.mcp_check_idempotency(v_user_id, 'create_fixed_item', p_idempotency_key);
  IF v_cached IS NOT NULL THEN
    RETURN v_cached;
  END IF;

  IF p_type IS NULL OR p_type NOT IN ('income_fixed', 'expense_fixed', 'expense_variable', 'saving_fixed') THEN
    RAISE EXCEPTION 'INVALID_FIXED_ITEM_TYPE';
  END IF;
  IF p_frequency IS NULL OR p_frequency NOT IN ('monthly', 'biweekly', 'weekly', 'yearly', 'one_time', 'bimonthly', 'quarterly', 'fourmonthly', 'biannual') THEN
    RAISE EXCEPTION 'INVALID_FREQUENCY';
  END IF;
  IF p_priority IS NULL OR p_priority NOT IN ('low', 'medium', 'high') THEN
    RAISE EXCEPTION 'INVALID_PRIORITY';
  END IF;
  IF p_amount IS NULL OR p_amount <= 0 THEN
    RAISE EXCEPTION 'AMOUNT_MUST_BE_POSITIVE';
  END IF;
  IF p_category IS NULL OR pg_catalog.btrim(p_category) = '' THEN
    RAISE EXCEPTION 'FIXED_ITEM_CATEGORY_REQUIRED';
  END IF;
  IF p_concept IS NULL OR pg_catalog.btrim(p_concept) = '' THEN
    RAISE EXCEPTION 'FIXED_ITEM_CONCEPT_REQUIRED';
  END IF;
  IF p_pay_day IS NOT NULL AND (p_pay_day < 1 OR p_pay_day > 31) THEN
    RAISE EXCEPTION 'INVALID_PAY_DAY';
  END IF;
  IF p_pay_week_day IS NOT NULL AND (p_pay_week_day < 0 OR p_pay_week_day > 6) THEN
    RAISE EXCEPTION 'INVALID_PAY_WEEK_DAY';
  END IF;
  IF p_frequency IN ('monthly', 'bimonthly', 'quarterly', 'fourmonthly', 'biannual') AND p_pay_day IS NULL THEN
    RAISE EXCEPTION 'PAY_DAY_REQUIRED_FOR_FREQUENCY';
  END IF;
  IF p_frequency = 'weekly' AND p_pay_week_day IS NULL THEN
    RAISE EXCEPTION 'PAY_WEEK_DAY_REQUIRED_FOR_WEEKLY';
  END IF;

  v_start := COALESCE(p_start_date, pg_catalog.now());
  v_end := COALESCE(p_end_date, v_start + INTERVAL '10 years');
  IF v_end <= v_start THEN
    RAISE EXCEPTION 'INVALID_DATE_RANGE';
  END IF;

  v_method := COALESCE(p_payment_method, 'cash');
  PERFORM public.mcp_validate_payment_method(v_user_id, p_account_id, v_method);
  v_icon := public.mcp_validate_icon(p_icon, NULL);

  INSERT INTO public.fixed_items (
    user_id, type, category, concept, amount, frequency, active, note,
    start_date, end_date, priority, pay_day, pay_week_day, payment_method,
    account_id, icon
  )
  VALUES (
    v_user_id, p_type, LEFT(pg_catalog.btrim(p_category), 60),
    LEFT(pg_catalog.btrim(p_concept), 140), pg_catalog.round(p_amount, 2),
    p_frequency, COALESCE(p_active, true), LEFT(p_note, 500), v_start, v_end,
    p_priority, p_pay_day, p_pay_week_day, v_method, p_account_id, v_icon
  )
  RETURNING * INTO v_fixed;

  v_res := pg_catalog.jsonb_build_object(
    'id', v_fixed.id,
    'type', v_fixed.type,
    'category', v_fixed.category,
    'concept', v_fixed.concept,
    'amount', v_fixed.amount,
    'frequency', v_fixed.frequency,
    'active', COALESCE(v_fixed.active, true),
    'note', v_fixed.note,
    'start_date', v_fixed.start_date,
    'end_date', v_fixed.end_date,
    'priority', v_fixed.priority,
    'pay_day', v_fixed.pay_day,
    'pay_week_day', v_fixed.pay_week_day,
    'payment_method', v_fixed.payment_method,
    'account_id', v_fixed.account_id,
    'icon', v_fixed.icon,
    'created_at', v_fixed.created_at,
    'updated_at', v_fixed.updated_at
  );

  PERFORM public.mcp_save_idempotency(v_user_id, 'create_fixed_item', p_idempotency_key, v_res);
  RETURN v_res;
END;
$$;

REVOKE ALL ON FUNCTION public.mcp_create_fixed_item(UUID, TEXT, TEXT, TEXT, TEXT, NUMERIC, TEXT, TEXT, TIMESTAMPTZ, TIMESTAMPTZ, INTEGER, INTEGER, TEXT, UUID, TEXT, JSONB, BOOLEAN) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mcp_create_fixed_item(UUID, TEXT, TEXT, TEXT, TEXT, NUMERIC, TEXT, TEXT, TIMESTAMPTZ, TIMESTAMPTZ, INTEGER, INTEGER, TEXT, UUID, TEXT, JSONB, BOOLEAN) TO service_role;

CREATE OR REPLACE FUNCTION public.mcp_update_fixed_item(
  p_grant_id UUID,
  p_idempotency_key TEXT,
  p_fixed_item_id UUID,
  p_type TEXT DEFAULT NULL,
  p_category TEXT DEFAULT NULL,
  p_concept TEXT DEFAULT NULL,
  p_amount NUMERIC DEFAULT NULL,
  p_frequency TEXT DEFAULT NULL,
  p_priority TEXT DEFAULT NULL,
  p_start_date TIMESTAMPTZ DEFAULT NULL,
  p_end_date TIMESTAMPTZ DEFAULT NULL,
  p_pay_day INTEGER DEFAULT NULL,
  p_pay_week_day INTEGER DEFAULT NULL,
  p_payment_method TEXT DEFAULT NULL,
  p_account_id UUID DEFAULT NULL,
  p_note TEXT DEFAULT NULL,
  p_icon JSONB DEFAULT NULL,
  p_active BOOLEAN DEFAULT NULL,
  p_clear_pay_day BOOLEAN DEFAULT false,
  p_clear_pay_week_day BOOLEAN DEFAULT false,
  p_clear_note BOOLEAN DEFAULT false,
  p_clear_icon BOOLEAN DEFAULT false,
  p_clear_account BOOLEAN DEFAULT false
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id UUID;
  v_cached JSONB;
  v_fixed RECORD;
  v_type TEXT;
  v_frequency TEXT;
  v_priority TEXT;
  v_amount NUMERIC;
  v_start TIMESTAMPTZ;
  v_end TIMESTAMPTZ;
  v_pay_day INTEGER;
  v_pay_week_day INTEGER;
  v_method TEXT;
  v_account_id UUID;
  v_note TEXT;
  v_icon JSONB;
  v_active BOOLEAN;
  v_res JSONB;
BEGIN
  PERFORM pg_catalog.set_config('statement_timeout', '3000ms', true);
  v_user_id := public.mcp_assert_grant_context(p_grant_id, 'mcp:write:fixed_items', true);
  v_cached := public.mcp_check_idempotency(v_user_id, 'update_fixed_item', p_idempotency_key);
  IF v_cached IS NOT NULL THEN
    RETURN v_cached;
  END IF;

  SELECT * INTO v_fixed
  FROM public.fixed_items f
  WHERE f.id = p_fixed_item_id AND f.user_id = v_user_id AND f.deleted_at IS NULL
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'FIXED_ITEM_NOT_FOUND';
  END IF;

  v_type := COALESCE(NULLIF(pg_catalog.btrim(p_type), ''), v_fixed.type);
  IF v_type NOT IN ('income_fixed', 'expense_fixed', 'expense_variable', 'saving_fixed') THEN
    RAISE EXCEPTION 'INVALID_FIXED_ITEM_TYPE';
  END IF;

  v_frequency := COALESCE(NULLIF(pg_catalog.btrim(p_frequency), ''), v_fixed.frequency);
  IF v_frequency NOT IN ('monthly', 'biweekly', 'weekly', 'yearly', 'one_time', 'bimonthly', 'quarterly', 'fourmonthly', 'biannual') THEN
    RAISE EXCEPTION 'INVALID_FREQUENCY';
  END IF;

  v_priority := COALESCE(NULLIF(pg_catalog.btrim(p_priority), ''), v_fixed.priority, 'medium');
  IF v_priority NOT IN ('low', 'medium', 'high') THEN
    RAISE EXCEPTION 'INVALID_PRIORITY';
  END IF;

  v_amount := COALESCE(p_amount, v_fixed.amount);
  IF v_amount IS NULL OR v_amount <= 0 THEN
    RAISE EXCEPTION 'AMOUNT_MUST_BE_POSITIVE';
  END IF;

  v_start := COALESCE(p_start_date, v_fixed.start_date, pg_catalog.now());
  v_end := COALESCE(p_end_date, v_fixed.end_date, v_start + INTERVAL '10 years');
  IF v_end <= v_start THEN
    RAISE EXCEPTION 'INVALID_DATE_RANGE';
  END IF;

  v_pay_day := CASE WHEN COALESCE(p_clear_pay_day, false) THEN NULL
                    ELSE COALESCE(p_pay_day, v_fixed.pay_day) END;
  v_pay_week_day := CASE WHEN COALESCE(p_clear_pay_week_day, false) THEN NULL
                         ELSE COALESCE(p_pay_week_day, v_fixed.pay_week_day) END;

  IF v_pay_day IS NOT NULL AND (v_pay_day < 1 OR v_pay_day > 31) THEN
    RAISE EXCEPTION 'INVALID_PAY_DAY';
  END IF;
  IF v_pay_week_day IS NOT NULL AND (v_pay_week_day < 0 OR v_pay_week_day > 6) THEN
    RAISE EXCEPTION 'INVALID_PAY_WEEK_DAY';
  END IF;
  IF v_frequency IN ('monthly', 'bimonthly', 'quarterly', 'fourmonthly', 'biannual') AND v_pay_day IS NULL THEN
    RAISE EXCEPTION 'PAY_DAY_REQUIRED_FOR_FREQUENCY';
  END IF;
  IF v_frequency = 'weekly' AND v_pay_week_day IS NULL THEN
    RAISE EXCEPTION 'PAY_WEEK_DAY_REQUIRED_FOR_WEEKLY';
  END IF;

  v_account_id := CASE WHEN COALESCE(p_clear_account, false) THEN NULL
                       ELSE COALESCE(p_account_id, v_fixed.account_id) END;
  v_method := COALESCE(p_payment_method, v_fixed.payment_method, 'cash');
  PERFORM public.mcp_validate_payment_method(v_user_id, v_account_id, v_method);

  IF COALESCE(p_clear_note, false) THEN
    v_note := NULL;
  ELSIF p_note IS NOT NULL THEN
    v_note := LEFT(p_note, 500);
  ELSE
    v_note := v_fixed.note;
  END IF;

  IF COALESCE(p_clear_icon, false) THEN
    v_icon := NULL;
  ELSIF p_icon IS NOT NULL AND p_icon <> 'null'::jsonb THEN
    v_icon := public.mcp_validate_icon(p_icon, NULL);
  ELSE
    v_icon := v_fixed.icon;
  END IF;

  v_active := COALESCE(p_active, v_fixed.active, true);

  UPDATE public.fixed_items
  SET type = v_type,
      category = COALESCE(NULLIF(LEFT(pg_catalog.btrim(p_category), 60), ''), category),
      concept = COALESCE(NULLIF(LEFT(pg_catalog.btrim(p_concept), 140), ''), concept),
      amount = pg_catalog.round(v_amount, 2),
      frequency = v_frequency,
      priority = v_priority,
      start_date = v_start,
      end_date = v_end,
      pay_day = v_pay_day,
      pay_week_day = v_pay_week_day,
      payment_method = v_method,
      account_id = v_account_id,
      note = v_note,
      icon = v_icon,
      active = v_active,
      updated_at = pg_catalog.now()
  WHERE id = p_fixed_item_id AND user_id = v_user_id
  RETURNING * INTO v_fixed;

  v_res := pg_catalog.jsonb_build_object(
    'id', v_fixed.id,
    'type', v_fixed.type,
    'category', v_fixed.category,
    'concept', v_fixed.concept,
    'amount', v_fixed.amount,
    'frequency', v_fixed.frequency,
    'active', COALESCE(v_fixed.active, true),
    'note', v_fixed.note,
    'start_date', v_fixed.start_date,
    'end_date', v_fixed.end_date,
    'priority', v_fixed.priority,
    'pay_day', v_fixed.pay_day,
    'pay_week_day', v_fixed.pay_week_day,
    'payment_method', v_fixed.payment_method,
    'account_id', v_fixed.account_id,
    'icon', v_fixed.icon,
    'created_at', v_fixed.created_at,
    'updated_at', v_fixed.updated_at
  );

  PERFORM public.mcp_save_idempotency(v_user_id, 'update_fixed_item', p_idempotency_key, v_res);
  RETURN v_res;
END;
$$;

REVOKE ALL ON FUNCTION public.mcp_update_fixed_item(UUID, TEXT, UUID, TEXT, TEXT, TEXT, NUMERIC, TEXT, TEXT, TIMESTAMPTZ, TIMESTAMPTZ, INTEGER, INTEGER, TEXT, UUID, TEXT, JSONB, BOOLEAN, BOOLEAN, BOOLEAN, BOOLEAN, BOOLEAN, BOOLEAN) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mcp_update_fixed_item(UUID, TEXT, UUID, TEXT, TEXT, TEXT, NUMERIC, TEXT, TEXT, TIMESTAMPTZ, TIMESTAMPTZ, INTEGER, INTEGER, TEXT, UUID, TEXT, JSONB, BOOLEAN, BOOLEAN, BOOLEAN, BOOLEAN, BOOLEAN, BOOLEAN) TO service_role;

-- ----------------------------------------------------------------------------
-- MV-2.3 — Metas: descripción, imagen, enlace, carpeta, pinned y aportes
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.mcp_create_goal(
  p_grant_id UUID,
  p_idempotency_key TEXT,
  p_name TEXT,
  p_description TEXT DEFAULT NULL,
  p_target NUMERIC DEFAULT NULL,
  p_saved NUMERIC DEFAULT 0,
  p_deadline TIMESTAMPTZ DEFAULT NULL,
  p_pinned BOOLEAN DEFAULT false,
  p_color TEXT DEFAULT NULL,
  p_emoji TEXT DEFAULT NULL,
  p_icon JSONB DEFAULT NULL,
  p_image_url TEXT DEFAULT NULL,
  p_purchase_url TEXT DEFAULT NULL,
  p_folder_id UUID DEFAULT NULL,
  p_account_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id UUID;
  v_cached JSONB;
  v_name TEXT;
  v_description TEXT;
  v_saved NUMERIC;
  v_icon JSONB;
  v_purchase_url TEXT;
  v_folder_exists BOOLEAN;
  v_acc_type TEXT;
  v_method TEXT;
  v_now TIMESTAMPTZ := pg_catalog.now();
  v_contributions JSONB := '[]'::jsonb;
  v_goal_id UUID;
  v_goal RECORD;
  v_res JSONB;
BEGIN
  PERFORM pg_catalog.set_config('statement_timeout', '3000ms', true);
  v_user_id := public.mcp_assert_grant_context(p_grant_id, 'mcp:write:goals', true);
  v_cached := public.mcp_check_idempotency(v_user_id, 'create_goal', p_idempotency_key);
  IF v_cached IS NOT NULL THEN
    RETURN v_cached;
  END IF;

  v_name := NULLIF(LEFT(pg_catalog.btrim(p_name), 100), '');
  IF v_name IS NULL THEN
    RAISE EXCEPTION 'GOAL_NAME_REQUIRED';
  END IF;
  IF p_target IS NULL OR p_target <= 0 THEN
    RAISE EXCEPTION 'AMOUNT_MUST_BE_POSITIVE';
  END IF;

  v_saved := pg_catalog.round(COALESCE(p_saved, 0), 2);
  IF v_saved < 0 THEN
    RAISE EXCEPTION 'INVALID_SAVED_AMOUNT';
  END IF;

  v_description := NULLIF(LEFT(pg_catalog.btrim(p_description), 2000), '');
  v_icon := public.mcp_validate_icon(p_icon, p_image_url);
  v_purchase_url := public.mcp_validate_safe_url(p_purchase_url, false);

  IF p_folder_id IS NOT NULL THEN
    SELECT EXISTS (
      SELECT 1 FROM public.goal_folders f
      WHERE f.id = p_folder_id AND f.user_id = v_user_id AND f.deleted_at IS NULL
    ) INTO v_folder_exists;
    IF NOT v_folder_exists THEN
      RAISE EXCEPTION 'GOAL_FOLDER_NOT_FOUND';
    END IF;
  END IF;

  IF p_account_id IS NOT NULL THEN
    SELECT a.type INTO v_acc_type
    FROM public.accounts a
    WHERE a.id = p_account_id AND a.user_id = v_user_id AND a.deleted_at IS NULL;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'ACCOUNT_NOT_FOUND';
    END IF;
    v_method := CASE WHEN v_acc_type = 'cash' THEN 'cash' ELSE 'transfer' END;
  END IF;

  IF COALESCE(p_pinned, false) THEN
    UPDATE public.goals g
    SET pinned = false, updated_at = v_now
    WHERE g.user_id = v_user_id AND COALESCE(g.pinned, false) IS TRUE AND g.deleted_at IS NULL;
  END IF;

  IF v_saved > 0 THEN
    v_contributions := pg_catalog.jsonb_build_array(
      pg_catalog.jsonb_build_object(
        'id', pg_catalog.gen_random_uuid(),
        'date', v_now,
        'amount', v_saved
      )
    );

    IF p_account_id IS NOT NULL THEN
      INSERT INTO public.transactions (
        user_id, type, category, concept, amount, date, note, payment_method, account_id
      )
      VALUES (
        v_user_id, 'saving', 'Meta', LEFT('Aporte ' || v_name, 140),
        v_saved, v_now, 'Aporte inicial', COALESCE(v_method, 'cash'), p_account_id
      );
    END IF;
  END IF;

  INSERT INTO public.goals (
    user_id, name, description, target, saved, emoji, color, deadline,
    icon, purchase_url, folder_id, pinned, contributions
  )
  VALUES (
    v_user_id,
    v_name,
    v_description,
    pg_catalog.round(p_target, 2),
    v_saved,
    COALESCE(NULLIF(pg_catalog.btrim(p_emoji), ''), '🎯'),
    COALESCE(NULLIF(pg_catalog.btrim(p_color), ''), 'gradient-primary'),
    p_deadline,
    v_icon,
    v_purchase_url,
    p_folder_id,
    COALESCE(p_pinned, false),
    v_contributions
  )
  RETURNING id INTO v_goal_id;

  SELECT * INTO v_goal FROM public.goals g WHERE g.id = v_goal_id;

  v_res := pg_catalog.jsonb_build_object(
    'id', v_goal.id,
    'name', v_goal.name,
    'description', v_goal.description,
    'target', v_goal.target,
    'saved', COALESCE(v_goal.saved, 0),
    'remaining', GREATEST(0, v_goal.target - COALESCE(v_goal.saved, 0)),
    'progress_pct', CASE WHEN v_goal.target > 0
      THEN LEAST(100, pg_catalog.round((COALESCE(v_goal.saved, 0) / v_goal.target) * 100.0, 2)) ELSE 0 END,
    'emoji', v_goal.emoji,
    'icon', v_goal.icon,
    'color', v_goal.color,
    'deadline', v_goal.deadline,
    'purchase_url', v_goal.purchase_url,
    'folder_id', v_goal.folder_id,
    'pinned', COALESCE(v_goal.pinned, false),
    'contributions', CASE WHEN pg_catalog.jsonb_typeof(v_goal.contributions) = 'array'
      THEN v_goal.contributions ELSE '[]'::jsonb END,
    'created_at', v_goal.created_at,
    'updated_at', v_goal.updated_at
  );

  PERFORM public.mcp_save_idempotency(v_user_id, 'create_goal', p_idempotency_key, v_res);
  RETURN v_res;
END;
$$;

REVOKE ALL ON FUNCTION public.mcp_create_goal(UUID, TEXT, TEXT, TEXT, NUMERIC, NUMERIC, TIMESTAMPTZ, BOOLEAN, TEXT, TEXT, JSONB, TEXT, TEXT, UUID, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mcp_create_goal(UUID, TEXT, TEXT, TEXT, NUMERIC, NUMERIC, TIMESTAMPTZ, BOOLEAN, TEXT, TEXT, JSONB, TEXT, TEXT, UUID, UUID) TO service_role;

CREATE OR REPLACE FUNCTION public.mcp_update_goal(
  p_grant_id UUID,
  p_idempotency_key TEXT,
  p_goal_id UUID,
  p_name TEXT DEFAULT NULL,
  p_description TEXT DEFAULT NULL,
  p_target NUMERIC DEFAULT NULL,
  p_saved NUMERIC DEFAULT NULL,
  p_deadline TIMESTAMPTZ DEFAULT NULL,
  p_pinned BOOLEAN DEFAULT NULL,
  p_color TEXT DEFAULT NULL,
  p_emoji TEXT DEFAULT NULL,
  p_icon JSONB DEFAULT NULL,
  p_image_url TEXT DEFAULT NULL,
  p_purchase_url TEXT DEFAULT NULL,
  p_folder_id UUID DEFAULT NULL,
  p_clear_deadline BOOLEAN DEFAULT false,
  p_clear_description BOOLEAN DEFAULT false,
  p_clear_purchase_url BOOLEAN DEFAULT false,
  p_clear_folder_id BOOLEAN DEFAULT false,
  p_clear_icon BOOLEAN DEFAULT false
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
  v_name TEXT;
  v_description TEXT;
  v_target NUMERIC;
  v_saved NUMERIC;
  v_deadline TIMESTAMPTZ;
  v_pinned BOOLEAN;
  v_icon JSONB;
  v_purchase_url TEXT;
  v_folder_id UUID;
  v_folder_exists BOOLEAN;
  v_res JSONB;
BEGIN
  PERFORM pg_catalog.set_config('statement_timeout', '3000ms', true);
  v_user_id := public.mcp_assert_grant_context(p_grant_id, 'mcp:write:goals', true);
  v_cached := public.mcp_check_idempotency(v_user_id, 'update_goal', p_idempotency_key);
  IF v_cached IS NOT NULL THEN
    RETURN v_cached;
  END IF;

  SELECT * INTO v_goal
  FROM public.goals g
  WHERE g.id = p_goal_id AND g.user_id = v_user_id AND g.deleted_at IS NULL
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'GOAL_NOT_FOUND';
  END IF;

  v_name := COALESCE(NULLIF(LEFT(pg_catalog.btrim(p_name), 100), ''), v_goal.name);
  v_target := COALESCE(p_target, v_goal.target);
  IF v_target IS NULL OR v_target <= 0 THEN
    RAISE EXCEPTION 'AMOUNT_MUST_BE_POSITIVE';
  END IF;

  v_saved := pg_catalog.round(COALESCE(p_saved, v_goal.saved, 0), 2);
  IF v_saved < 0 THEN
    RAISE EXCEPTION 'INVALID_SAVED_AMOUNT';
  END IF;

  IF COALESCE(p_clear_description, false) THEN
    v_description := NULL;
  ELSIF p_description IS NOT NULL THEN
    v_description := NULLIF(LEFT(pg_catalog.btrim(p_description), 2000), '');
  ELSE
    v_description := v_goal.description;
  END IF;

  IF COALESCE(p_clear_deadline, false) THEN
    v_deadline := NULL;
  ELSE
    v_deadline := COALESCE(p_deadline, v_goal.deadline);
  END IF;

  IF COALESCE(p_clear_purchase_url, false) THEN
    v_purchase_url := NULL;
  ELSIF p_purchase_url IS NOT NULL THEN
    v_purchase_url := public.mcp_validate_safe_url(p_purchase_url, false);
  ELSE
    v_purchase_url := v_goal.purchase_url;
  END IF;

  IF COALESCE(p_clear_icon, false) THEN
    v_icon := NULL;
  ELSIF p_image_url IS NOT NULL AND pg_catalog.btrim(p_image_url) <> '' THEN
    v_icon := public.mcp_validate_icon(NULL, p_image_url);
  ELSIF p_icon IS NOT NULL AND p_icon <> 'null'::jsonb THEN
    v_icon := public.mcp_validate_icon(p_icon, NULL);
  ELSE
    v_icon := v_goal.icon;
  END IF;

  IF COALESCE(p_clear_folder_id, false) THEN
    v_folder_id := NULL;
  ELSIF p_folder_id IS NOT NULL THEN
    SELECT EXISTS (
      SELECT 1 FROM public.goal_folders f
      WHERE f.id = p_folder_id AND f.user_id = v_user_id AND f.deleted_at IS NULL
    ) INTO v_folder_exists;
    IF NOT v_folder_exists THEN
      RAISE EXCEPTION 'GOAL_FOLDER_NOT_FOUND';
    END IF;
    v_folder_id := p_folder_id;
  ELSE
    v_folder_id := v_goal.folder_id;
  END IF;

  v_pinned := COALESCE(p_pinned, COALESCE(v_goal.pinned, false));
  IF v_pinned IS TRUE THEN
    UPDATE public.goals g
    SET pinned = false, updated_at = pg_catalog.now()
    WHERE g.user_id = v_user_id
      AND g.id <> p_goal_id
      AND COALESCE(g.pinned, false) IS TRUE
      AND g.deleted_at IS NULL;
  END IF;

  UPDATE public.goals
  SET name = v_name,
      description = v_description,
      target = pg_catalog.round(v_target, 2),
      saved = v_saved,
      emoji = COALESCE(NULLIF(pg_catalog.btrim(p_emoji), ''), emoji, '🎯'),
      color = COALESCE(NULLIF(pg_catalog.btrim(p_color), ''), color, 'gradient-primary'),
      deadline = v_deadline,
      icon = v_icon,
      purchase_url = v_purchase_url,
      folder_id = v_folder_id,
      pinned = v_pinned,
      updated_at = pg_catalog.now()
  WHERE id = p_goal_id AND user_id = v_user_id
  RETURNING * INTO v_goal;

  v_res := pg_catalog.jsonb_build_object(
    'id', v_goal.id,
    'name', v_goal.name,
    'description', v_goal.description,
    'target', v_goal.target,
    'saved', COALESCE(v_goal.saved, 0),
    'remaining', GREATEST(0, v_goal.target - COALESCE(v_goal.saved, 0)),
    'progress_pct', CASE WHEN v_goal.target > 0
      THEN LEAST(100, pg_catalog.round((COALESCE(v_goal.saved, 0) / v_goal.target) * 100.0, 2)) ELSE 0 END,
    'emoji', v_goal.emoji,
    'icon', v_goal.icon,
    'color', v_goal.color,
    'deadline', v_goal.deadline,
    'purchase_url', v_goal.purchase_url,
    'folder_id', v_goal.folder_id,
    'pinned', COALESCE(v_goal.pinned, false),
    'contributions', CASE WHEN pg_catalog.jsonb_typeof(v_goal.contributions) = 'array'
      THEN v_goal.contributions ELSE '[]'::jsonb END,
    'created_at', v_goal.created_at,
    'updated_at', v_goal.updated_at
  );

  PERFORM public.mcp_save_idempotency(v_user_id, 'update_goal', p_idempotency_key, v_res);
  RETURN v_res;
END;
$$;

REVOKE ALL ON FUNCTION public.mcp_update_goal(UUID, TEXT, UUID, TEXT, TEXT, NUMERIC, NUMERIC, TIMESTAMPTZ, BOOLEAN, TEXT, TEXT, JSONB, TEXT, TEXT, UUID, BOOLEAN, BOOLEAN, BOOLEAN, BOOLEAN, BOOLEAN) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mcp_update_goal(UUID, TEXT, UUID, TEXT, TEXT, NUMERIC, NUMERIC, TIMESTAMPTZ, BOOLEAN, TEXT, TEXT, JSONB, TEXT, TEXT, UUID, BOOLEAN, BOOLEAN, BOOLEAN, BOOLEAN, BOOLEAN) TO service_role;

CREATE OR REPLACE FUNCTION public.mcp_contribute_goal(
  p_grant_id UUID,
  p_idempotency_key TEXT,
  p_goal_id UUID,
  p_amount NUMERIC,
  p_date TIMESTAMPTZ DEFAULT NULL,
  p_account_id UUID DEFAULT NULL,
  p_note TEXT DEFAULT NULL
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
  v_new_saved NUMERIC;
  v_contrib JSONB;
  v_method TEXT := 'cash';
  v_tx_id UUID;
  v_when TIMESTAMPTZ;
  v_res JSONB;
BEGIN
  PERFORM pg_catalog.set_config('statement_timeout', '3000ms', true);
  v_user_id := public.mcp_assert_grant_context(p_grant_id, 'mcp:write:goals', true);
  v_cached := public.mcp_check_idempotency(v_user_id, 'contribute_goal', p_idempotency_key);
  IF v_cached IS NOT NULL THEN
    RETURN v_cached;
  END IF;

  IF p_amount IS NULL OR p_amount = 0 THEN
    RAISE EXCEPTION 'AMOUNT_MUST_BE_NONZERO';
  END IF;

  SELECT id, name, target, COALESCE(saved, 0) AS saved,
         CASE WHEN pg_catalog.jsonb_typeof(contributions) = 'array' THEN contributions ELSE '[]'::jsonb END AS contributions
  INTO v_goal
  FROM public.goals
  WHERE id = p_goal_id AND user_id = v_user_id AND deleted_at IS NULL
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'GOAL_NOT_FOUND';
  END IF;

  v_new_saved := pg_catalog.round(v_goal.saved + p_amount, 2);
  IF v_new_saved < 0 THEN
    RAISE EXCEPTION 'INSUFFICIENT_GOAL_SAVED';
  END IF;

  v_when := COALESCE(p_date, pg_catalog.now());

  IF p_account_id IS NOT NULL THEN
    SELECT CASE WHEN a.type = 'cash' THEN 'cash' ELSE 'transfer' END INTO v_method
    FROM public.accounts a
    WHERE a.id = p_account_id AND a.user_id = v_user_id AND a.deleted_at IS NULL;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'ACCOUNT_NOT_FOUND';
    END IF;
  END IF;

  v_contrib := pg_catalog.jsonb_build_object(
    'id', pg_catalog.gen_random_uuid(),
    'amount', pg_catalog.round(p_amount, 2),
    'date', v_when,
    'accountId', p_account_id
  );

  UPDATE public.goals
  SET saved = v_new_saved,
      contributions = v_goal.contributions || pg_catalog.jsonb_build_array(v_contrib),
      updated_at = pg_catalog.now()
  WHERE id = p_goal_id AND user_id = v_user_id;

  INSERT INTO public.transactions (
    user_id, type, category, concept, amount, date, note, account_id, payment_method
  )
  VALUES (
    v_user_id,
    CASE WHEN p_amount >= 0 THEN 'saving' ELSE 'income' END,
    'Meta',
    LEFT((CASE WHEN p_amount >= 0 THEN 'Aporte ' ELSE 'Retiro ' END) || v_goal.name, 140),
    ABS(pg_catalog.round(p_amount, 2)),
    v_when,
    LEFT(p_note, 500),
    p_account_id,
    v_method
  )
  RETURNING id INTO v_tx_id;

  v_res := pg_catalog.jsonb_build_object(
    'goal_id', p_goal_id,
    'goal_name', v_goal.name,
    'saved', v_new_saved,
    'target', v_goal.target,
    'transaction_id', v_tx_id,
    'amount', pg_catalog.round(p_amount, 2)
  );

  PERFORM public.mcp_save_idempotency(v_user_id, 'contribute_goal', p_idempotency_key, v_res);
  RETURN v_res;
END;
$$;

REVOKE ALL ON FUNCTION public.mcp_contribute_goal(UUID, TEXT, UUID, NUMERIC, TIMESTAMPTZ, UUID, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mcp_contribute_goal(UUID, TEXT, UUID, NUMERIC, TIMESTAMPTZ, UUID, TEXT) TO service_role;

CREATE OR REPLACE FUNCTION public.mcp_create_goal_folder(
  p_grant_id UUID,
  p_idempotency_key TEXT,
  p_name TEXT,
  p_color TEXT DEFAULT NULL,
  p_icon JSONB DEFAULT NULL,
  p_parent_id UUID DEFAULT NULL,
  p_order INTEGER DEFAULT 0
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id UUID;
  v_cached JSONB;
  v_folder RECORD;
  v_res JSONB;
BEGIN
  PERFORM pg_catalog.set_config('statement_timeout', '3000ms', true);
  v_user_id := public.mcp_assert_grant_context(p_grant_id, 'mcp:write:goals', true);
  v_cached := public.mcp_check_idempotency(v_user_id, 'create_goal_folder', p_idempotency_key);
  IF v_cached IS NOT NULL THEN
    RETURN v_cached;
  END IF;

  IF p_name IS NULL OR pg_catalog.btrim(p_name) = '' THEN
    RAISE EXCEPTION 'GOAL_FOLDER_NAME_REQUIRED';
  END IF;
  IF pg_catalog.char_length(pg_catalog.btrim(p_name)) > 100 THEN
    RAISE EXCEPTION 'GOAL_FOLDER_NAME_TOO_LONG';
  END IF;
  IF p_order IS NOT NULL AND p_order < 0 THEN
    RAISE EXCEPTION 'INVALID_GOAL_FOLDER_ORDER';
  END IF;

  PERFORM public.mcp_validate_goal_folder_parent(v_user_id, NULL, p_parent_id);

  INSERT INTO public.goal_folders (user_id, name, color, icon, parent_id, "order")
  VALUES (
    v_user_id,
    LEFT(pg_catalog.btrim(p_name), 100),
    COALESCE(NULLIF(pg_catalog.btrim(p_color), ''), 'gradient-primary'),
    public.mcp_validate_icon(p_icon, NULL),
    p_parent_id,
    COALESCE(p_order, 0)
  )
  RETURNING * INTO v_folder;

  v_res := pg_catalog.jsonb_build_object(
    'id', v_folder.id,
    'name', v_folder.name,
    'color', v_folder.color,
    'icon', v_folder.icon,
    'parent_id', v_folder.parent_id,
    'order', v_folder."order",
    'created_at', v_folder.created_at,
    'updated_at', v_folder.updated_at
  );

  PERFORM public.mcp_save_idempotency(v_user_id, 'create_goal_folder', p_idempotency_key, v_res);
  RETURN v_res;
END;
$$;

REVOKE ALL ON FUNCTION public.mcp_create_goal_folder(UUID, TEXT, TEXT, TEXT, JSONB, UUID, INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mcp_create_goal_folder(UUID, TEXT, TEXT, TEXT, JSONB, UUID, INTEGER) TO service_role;

CREATE OR REPLACE FUNCTION public.mcp_update_goal_folder(
  p_grant_id UUID,
  p_idempotency_key TEXT,
  p_folder_id UUID,
  p_name TEXT DEFAULT NULL,
  p_color TEXT DEFAULT NULL,
  p_icon JSONB DEFAULT NULL,
  p_parent_id UUID DEFAULT NULL,
  p_order INTEGER DEFAULT NULL,
  p_clear_parent BOOLEAN DEFAULT false,
  p_clear_icon BOOLEAN DEFAULT false
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id UUID;
  v_cached JSONB;
  v_folder RECORD;
  v_parent_id UUID;
  v_icon JSONB;
  v_res JSONB;
BEGIN
  PERFORM pg_catalog.set_config('statement_timeout', '3000ms', true);
  v_user_id := public.mcp_assert_grant_context(p_grant_id, 'mcp:write:goals', true);
  v_cached := public.mcp_check_idempotency(v_user_id, 'update_goal_folder', p_idempotency_key);
  IF v_cached IS NOT NULL THEN
    RETURN v_cached;
  END IF;

  SELECT * INTO v_folder
  FROM public.goal_folders f
  WHERE f.id = p_folder_id AND f.user_id = v_user_id AND f.deleted_at IS NULL
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'GOAL_FOLDER_NOT_FOUND';
  END IF;

  IF p_name IS NOT NULL AND pg_catalog.char_length(pg_catalog.btrim(p_name)) > 100 THEN
    RAISE EXCEPTION 'GOAL_FOLDER_NAME_TOO_LONG';
  END IF;
  IF p_order IS NOT NULL AND p_order < 0 THEN
    RAISE EXCEPTION 'INVALID_GOAL_FOLDER_ORDER';
  END IF;

  v_parent_id := CASE WHEN COALESCE(p_clear_parent, false) THEN NULL
                      ELSE COALESCE(p_parent_id, v_folder.parent_id) END;
  PERFORM public.mcp_validate_goal_folder_parent(v_user_id, p_folder_id, v_parent_id);

  IF COALESCE(p_clear_icon, false) THEN
    v_icon := NULL;
  ELSIF p_icon IS NOT NULL AND p_icon <> 'null'::jsonb THEN
    v_icon := public.mcp_validate_icon(p_icon, NULL);
  ELSE
    v_icon := v_folder.icon;
  END IF;

  UPDATE public.goal_folders
  SET name = COALESCE(NULLIF(LEFT(pg_catalog.btrim(p_name), 100), ''), name),
      color = COALESCE(NULLIF(pg_catalog.btrim(p_color), ''), color, 'gradient-primary'),
      icon = v_icon,
      parent_id = v_parent_id,
      "order" = COALESCE(p_order, "order", 0),
      updated_at = pg_catalog.now()
  WHERE id = p_folder_id AND user_id = v_user_id
  RETURNING * INTO v_folder;

  v_res := pg_catalog.jsonb_build_object(
    'id', v_folder.id,
    'name', v_folder.name,
    'color', v_folder.color,
    'icon', v_folder.icon,
    'parent_id', v_folder.parent_id,
    'order', v_folder."order",
    'created_at', v_folder.created_at,
    'updated_at', v_folder.updated_at
  );

  PERFORM public.mcp_save_idempotency(v_user_id, 'update_goal_folder', p_idempotency_key, v_res);
  RETURN v_res;
END;
$$;

REVOKE ALL ON FUNCTION public.mcp_update_goal_folder(UUID, TEXT, UUID, TEXT, TEXT, JSONB, UUID, INTEGER, BOOLEAN, BOOLEAN) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mcp_update_goal_folder(UUID, TEXT, UUID, TEXT, TEXT, JSONB, UUID, INTEGER, BOOLEAN, BOOLEAN) TO service_role;

-- ----------------------------------------------------------------------------
-- MV-2.3 — Deudas y abonos: edición total, transferencias y pago externo
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.mcp_create_debt(
  p_grant_id UUID,
  p_idempotency_key TEXT,
  p_person TEXT,
  p_concept TEXT,
  p_amount NUMERIC,
  p_direction TEXT DEFAULT 'owed_to_me',
  p_date TIMESTAMPTZ DEFAULT NULL,
  p_due_date TIMESTAMPTZ DEFAULT NULL,
  p_account_id UUID DEFAULT NULL,
  p_note TEXT DEFAULT NULL,
  p_icon JSONB DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id UUID;
  v_cached JSONB;
  v_acc_exists BOOLEAN;
  v_note TEXT;
  v_direction TEXT;
  v_debt RECORD;
  v_res JSONB;
BEGIN
  PERFORM pg_catalog.set_config('statement_timeout', '3000ms', true);
  v_user_id := public.mcp_assert_grant_context(p_grant_id, 'mcp:write:debts', true);
  v_cached := public.mcp_check_idempotency(v_user_id, 'create_debt', p_idempotency_key);
  IF v_cached IS NOT NULL THEN
    RETURN v_cached;
  END IF;

  IF p_amount IS NULL OR p_amount <= 0 THEN
    RAISE EXCEPTION 'AMOUNT_MUST_BE_POSITIVE';
  END IF;
  IF p_person IS NULL OR pg_catalog.btrim(p_person) = '' THEN
    RAISE EXCEPTION 'DEBT_PERSON_REQUIRED';
  END IF;
  IF p_concept IS NULL OR pg_catalog.btrim(p_concept) = '' THEN
    RAISE EXCEPTION 'DEBT_CONCEPT_REQUIRED';
  END IF;

  v_direction := COALESCE(NULLIF(pg_catalog.btrim(p_direction), ''), 'owed_to_me');
  IF v_direction NOT IN ('owed_to_me', 'i_owe') THEN
    RAISE EXCEPTION 'INVALID_DEBT_DIRECTION';
  END IF;

  IF p_account_id IS NOT NULL THEN
    SELECT EXISTS (
      SELECT 1 FROM public.accounts a
      WHERE a.id = p_account_id AND a.user_id = v_user_id AND a.deleted_at IS NULL
    ) INTO v_acc_exists;
    IF NOT v_acc_exists THEN
      RAISE EXCEPTION 'ACCOUNT_NOT_FOUND';
    END IF;
  END IF;

  v_note := NULLIF(pg_catalog.btrim(LEFT(COALESCE(p_note, ''), 480)), '');
  IF v_direction = 'i_owe' THEN
    IF v_note IS NULL THEN
      v_note := '[yo_debo]';
    ELSIF v_note NOT LIKE '%[yo_debo]%' THEN
      v_note := '[yo_debo] ' || v_note;
    END IF;
  END IF;

  INSERT INTO public.debts (
    user_id, person, concept, amount, date, due_date, note, account_id, icon
  )
  VALUES (
    v_user_id,
    LEFT(pg_catalog.btrim(p_person), 100),
    LEFT(pg_catalog.btrim(p_concept), 140),
    pg_catalog.round(p_amount, 2),
    COALESCE(p_date, pg_catalog.now()),
    p_due_date,
    v_note,
    p_account_id,
    public.mcp_validate_icon(p_icon, NULL)
  )
  RETURNING * INTO v_debt;

  v_res := pg_catalog.jsonb_build_object(
    'id', v_debt.id,
    'person', v_debt.person,
    'concept', v_debt.concept,
    'direction', CASE WHEN COALESCE(v_debt.note, '') LIKE '%[yo_debo]%' THEN 'i_owe' ELSE 'owed_to_me' END,
    'amount', v_debt.amount,
    'paid_amount', 0,
    'remaining_amount', v_debt.amount,
    'status', 'open',
    'date', v_debt.date,
    'due_date', v_debt.due_date,
    'account_id', v_debt.account_id,
    'note', v_debt.note,
    'icon', v_debt.icon,
    'created_at', v_debt.created_at,
    'updated_at', v_debt.updated_at,
    'payments', '[]'::jsonb
  );

  PERFORM public.mcp_save_idempotency(v_user_id, 'create_debt', p_idempotency_key, v_res);
  RETURN v_res;
END;
$$;

REVOKE ALL ON FUNCTION public.mcp_create_debt(UUID, TEXT, TEXT, TEXT, NUMERIC, TEXT, TIMESTAMPTZ, TIMESTAMPTZ, UUID, TEXT, JSONB) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mcp_create_debt(UUID, TEXT, TEXT, TEXT, NUMERIC, TEXT, TIMESTAMPTZ, TIMESTAMPTZ, UUID, TEXT, JSONB) TO service_role;

CREATE OR REPLACE FUNCTION public.mcp_update_debt(
  p_grant_id UUID,
  p_idempotency_key TEXT,
  p_debt_id UUID,
  p_person TEXT DEFAULT NULL,
  p_concept TEXT DEFAULT NULL,
  p_amount NUMERIC DEFAULT NULL,
  p_direction TEXT DEFAULT NULL,
  p_date TIMESTAMPTZ DEFAULT NULL,
  p_due_date TIMESTAMPTZ DEFAULT NULL,
  p_account_id UUID DEFAULT NULL,
  p_note TEXT DEFAULT NULL,
  p_icon JSONB DEFAULT NULL,
  p_clear_due_date BOOLEAN DEFAULT false,
  p_clear_account BOOLEAN DEFAULT false,
  p_clear_note BOOLEAN DEFAULT false,
  p_clear_icon BOOLEAN DEFAULT false
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id UUID;
  v_cached JSONB;
  v_debt RECORD;
  v_direction TEXT;
  v_note TEXT;
  v_amount NUMERIC;
  v_account_id UUID;
  v_due_date TIMESTAMPTZ;
  v_icon JSONB;
  v_acc_exists BOOLEAN;
  v_paid NUMERIC := 0;
  v_payments JSONB;
  v_res JSONB;
BEGIN
  PERFORM pg_catalog.set_config('statement_timeout', '3000ms', true);
  v_user_id := public.mcp_assert_grant_context(p_grant_id, 'mcp:write:debts', true);
  v_cached := public.mcp_check_idempotency(v_user_id, 'update_debt', p_idempotency_key);
  IF v_cached IS NOT NULL THEN
    RETURN v_cached;
  END IF;

  SELECT * INTO v_debt
  FROM public.debts d
  WHERE d.id = p_debt_id AND d.user_id = v_user_id AND d.deleted_at IS NULL
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'DEBT_NOT_FOUND';
  END IF;

  v_amount := COALESCE(p_amount, v_debt.amount);
  IF v_amount IS NULL OR v_amount <= 0 THEN
    RAISE EXCEPTION 'AMOUNT_MUST_BE_POSITIVE';
  END IF;

  v_direction := COALESCE(
    NULLIF(pg_catalog.btrim(p_direction), ''),
    CASE WHEN COALESCE(v_debt.note, '') LIKE '%[yo_debo]%' THEN 'i_owe' ELSE 'owed_to_me' END
  );
  IF v_direction NOT IN ('owed_to_me', 'i_owe') THEN
    RAISE EXCEPTION 'INVALID_DEBT_DIRECTION';
  END IF;

  IF COALESCE(p_clear_note, false) THEN
    v_note := NULL;
  ELSIF p_note IS NOT NULL THEN
    v_note := NULLIF(pg_catalog.btrim(LEFT(p_note, 480)), '');
  ELSE
    v_note := v_debt.note;
  END IF;

  IF p_direction IS NOT NULL AND v_note IS NOT NULL THEN
    v_note := NULLIF(pg_catalog.btrim(pg_catalog.regexp_replace(v_note, '\s*\[yo_debo\]\s*', ' ', 'gi')), '');
  END IF;

  IF v_direction = 'i_owe' THEN
    IF v_note IS NULL THEN
      v_note := '[yo_debo]';
    ELSIF v_note NOT LIKE '%[yo_debo]%' THEN
      v_note := '[yo_debo] ' || v_note;
    END IF;
  ELSE
    v_note := NULLIF(pg_catalog.btrim(pg_catalog.regexp_replace(COALESCE(v_note, ''), '\s*\[yo_debo\]\s*', ' ', 'gi')), '');
  END IF;

  IF COALESCE(p_clear_due_date, false) THEN
    v_due_date := NULL;
  ELSE
    v_due_date := COALESCE(p_due_date, v_debt.due_date);
  END IF;

  IF COALESCE(p_clear_account, false) THEN
    v_account_id := NULL;
  ELSE
    v_account_id := COALESCE(p_account_id, v_debt.account_id);
  END IF;
  IF v_account_id IS NOT NULL THEN
    SELECT EXISTS (
      SELECT 1 FROM public.accounts a
      WHERE a.id = v_account_id AND a.user_id = v_user_id AND a.deleted_at IS NULL
    ) INTO v_acc_exists;
    IF NOT v_acc_exists THEN
      RAISE EXCEPTION 'ACCOUNT_NOT_FOUND';
    END IF;
  END IF;

  IF COALESCE(p_clear_icon, false) THEN
    v_icon := NULL;
  ELSIF p_icon IS NOT NULL AND p_icon <> 'null'::jsonb THEN
    v_icon := public.mcp_validate_icon(p_icon, NULL);
  ELSE
    v_icon := v_debt.icon;
  END IF;

  UPDATE public.debts
  SET person = COALESCE(NULLIF(LEFT(pg_catalog.btrim(p_person), 100), ''), person),
      concept = COALESCE(NULLIF(LEFT(pg_catalog.btrim(p_concept), 140), ''), concept),
      amount = pg_catalog.round(v_amount, 2),
      date = COALESCE(p_date, date),
      due_date = v_due_date,
      account_id = v_account_id,
      note = v_note,
      icon = v_icon,
      updated_at = pg_catalog.now()
  WHERE id = p_debt_id AND user_id = v_user_id
  RETURNING * INTO v_debt;

  SELECT
    COALESCE(SUM(dp.amount), 0),
    COALESCE(
      pg_catalog.jsonb_agg(
        pg_catalog.jsonb_build_object(
          'id', dp.id,
          'amount', dp.amount,
          'date', dp.date,
          'payment_method', dp.payment_method,
          'account_id', dp.account_id,
          'transfer_to_account_id', dp.transfer_to_account_id,
          'external_payee', dp.external_payee,
          'note', dp.note,
          'created_at', dp.created_at
        )
        ORDER BY dp.date DESC
      ),
      '[]'::jsonb
    )
  INTO v_paid, v_payments
  FROM public.debt_payments dp
  WHERE dp.user_id = v_user_id AND dp.debt_id = p_debt_id AND dp.deleted_at IS NULL;

  v_res := pg_catalog.jsonb_build_object(
    'id', v_debt.id,
    'person', v_debt.person,
    'concept', v_debt.concept,
    'direction', CASE WHEN COALESCE(v_debt.note, '') LIKE '%[yo_debo]%' THEN 'i_owe' ELSE 'owed_to_me' END,
    'amount', v_debt.amount,
    'paid_amount', pg_catalog.round(v_paid, 2),
    'remaining_amount', GREATEST(0, pg_catalog.round(v_debt.amount - v_paid, 2)),
    'status', CASE WHEN v_paid >= v_debt.amount THEN 'settled' ELSE 'open' END,
    'date', v_debt.date,
    'due_date', v_debt.due_date,
    'account_id', v_debt.account_id,
    'note', v_debt.note,
    'icon', v_debt.icon,
    'created_at', v_debt.created_at,
    'updated_at', v_debt.updated_at,
    'payments', v_payments
  );

  PERFORM public.mcp_save_idempotency(v_user_id, 'update_debt', p_idempotency_key, v_res);
  RETURN v_res;
END;
$$;

REVOKE ALL ON FUNCTION public.mcp_update_debt(UUID, TEXT, UUID, TEXT, TEXT, NUMERIC, TEXT, TIMESTAMPTZ, TIMESTAMPTZ, UUID, TEXT, JSONB, BOOLEAN, BOOLEAN, BOOLEAN, BOOLEAN) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mcp_update_debt(UUID, TEXT, UUID, TEXT, TEXT, NUMERIC, TEXT, TIMESTAMPTZ, TIMESTAMPTZ, UUID, TEXT, JSONB, BOOLEAN, BOOLEAN, BOOLEAN, BOOLEAN) TO service_role;

CREATE OR REPLACE FUNCTION public.mcp_record_debt_payment(
  p_grant_id UUID,
  p_idempotency_key TEXT,
  p_debt_id UUID,
  p_amount NUMERIC,
  p_date TIMESTAMPTZ DEFAULT NULL,
  p_account_id UUID DEFAULT NULL,
  p_payment_method TEXT DEFAULT NULL,
  p_note TEXT DEFAULT NULL,
  p_transfer_to_account_id UUID DEFAULT NULL,
  p_external_payee JSONB DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id UUID;
  v_cached JSONB;
  v_debt RECORD;
  v_method TEXT;
  v_payee JSONB;
  v_transfer_exists BOOLEAN;
  v_paid_total NUMERIC;
  v_payment RECORD;
  v_res JSONB;
BEGIN
  PERFORM pg_catalog.set_config('statement_timeout', '3000ms', true);
  v_user_id := public.mcp_assert_grant_context(p_grant_id, 'mcp:write:debts', true);
  v_cached := public.mcp_check_idempotency(v_user_id, 'record_debt_payment', p_idempotency_key);
  IF v_cached IS NOT NULL THEN
    RETURN v_cached;
  END IF;

  IF p_amount IS NULL OR p_amount <= 0 THEN
    RAISE EXCEPTION 'AMOUNT_MUST_BE_POSITIVE';
  END IF;

  SELECT id, person, concept, amount INTO v_debt
  FROM public.debts
  WHERE id = p_debt_id AND user_id = v_user_id AND deleted_at IS NULL;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'DEBT_NOT_FOUND';
  END IF;

  v_method := COALESCE(p_payment_method, CASE WHEN p_account_id IS NULL THEN 'cash' ELSE 'transfer' END);
  PERFORM public.mcp_validate_payment_method(v_user_id, p_account_id, v_method);

  IF p_transfer_to_account_id IS NOT NULL THEN
    IF v_method <> 'transfer' OR p_account_id IS NULL OR p_transfer_to_account_id = p_account_id THEN
      RAISE EXCEPTION 'INVALID_TRANSFER_TARGET';
    END IF;
    SELECT EXISTS (
      SELECT 1 FROM public.accounts a
      WHERE a.id = p_transfer_to_account_id AND a.user_id = v_user_id AND a.deleted_at IS NULL
    ) INTO v_transfer_exists;
    IF NOT v_transfer_exists THEN
      RAISE EXCEPTION 'INVALID_TRANSFER_TARGET';
    END IF;
    IF p_external_payee IS NOT NULL AND p_external_payee <> 'null'::jsonb THEN
      RAISE EXCEPTION 'EXTERNAL_PAYEE_NOT_ALLOWED_WITH_TRANSFER_TARGET';
    END IF;
    v_payee := NULL;
  ELSE
    v_payee := public.mcp_validate_external_payee(p_external_payee, v_method);
  END IF;

  INSERT INTO public.debt_payments (
    user_id, debt_id, amount, date, note, payment_method, account_id,
    transfer_to_account_id, external_payee
  )
  VALUES (
    v_user_id, p_debt_id, pg_catalog.round(p_amount, 2),
    COALESCE(p_date, pg_catalog.now()), LEFT(p_note, 500), v_method, p_account_id,
    p_transfer_to_account_id, v_payee
  )
  RETURNING * INTO v_payment;

  SELECT COALESCE(SUM(dp.amount), 0) INTO v_paid_total
  FROM public.debt_payments dp
  WHERE dp.user_id = v_user_id AND dp.debt_id = p_debt_id AND dp.deleted_at IS NULL;

  v_res := pg_catalog.jsonb_build_object(
    'payment_id', v_payment.id,
    'id', v_payment.id,
    'debt_id', p_debt_id,
    'person', v_debt.person,
    'amount', v_payment.amount,
    'date', v_payment.date,
    'note', v_payment.note,
    'payment_method', v_payment.payment_method,
    'account_id', v_payment.account_id,
    'transfer_to_account_id', v_payment.transfer_to_account_id,
    'external_payee', v_payment.external_payee,
    'paid_amount', pg_catalog.round(v_paid_total, 2),
    'remaining_amount', GREATEST(0, pg_catalog.round(v_debt.amount - v_paid_total, 2))
  );

  PERFORM public.mcp_save_idempotency(v_user_id, 'record_debt_payment', p_idempotency_key, v_res);
  RETURN v_res;
END;
$$;

REVOKE ALL ON FUNCTION public.mcp_record_debt_payment(UUID, TEXT, UUID, NUMERIC, TIMESTAMPTZ, UUID, TEXT, TEXT, UUID, JSONB) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mcp_record_debt_payment(UUID, TEXT, UUID, NUMERIC, TIMESTAMPTZ, UUID, TEXT, TEXT, UUID, JSONB) TO service_role;

CREATE OR REPLACE FUNCTION public.mcp_update_debt_payment(
  p_grant_id UUID,
  p_idempotency_key TEXT,
  p_payment_id UUID,
  p_amount NUMERIC DEFAULT NULL,
  p_date TIMESTAMPTZ DEFAULT NULL,
  p_account_id UUID DEFAULT NULL,
  p_payment_method TEXT DEFAULT NULL,
  p_note TEXT DEFAULT NULL,
  p_transfer_to_account_id UUID DEFAULT NULL,
  p_external_payee JSONB DEFAULT NULL,
  p_clear_note BOOLEAN DEFAULT false,
  p_clear_external_payee BOOLEAN DEFAULT false,
  p_clear_transfer_target BOOLEAN DEFAULT false
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id UUID;
  v_cached JSONB;
  v_payment RECORD;
  v_debt RECORD;
  v_amount NUMERIC;
  v_account_id UUID;
  v_transfer_to UUID;
  v_method TEXT;
  v_note TEXT;
  v_payee JSONB;
  v_transfer_exists BOOLEAN;
  v_paid_total NUMERIC;
  v_res JSONB;
BEGIN
  PERFORM pg_catalog.set_config('statement_timeout', '3000ms', true);
  v_user_id := public.mcp_assert_grant_context(p_grant_id, 'mcp:write:debts', true);
  v_cached := public.mcp_check_idempotency(v_user_id, 'update_debt_payment', p_idempotency_key);
  IF v_cached IS NOT NULL THEN
    RETURN v_cached;
  END IF;

  SELECT * INTO v_payment
  FROM public.debt_payments dp
  WHERE dp.id = p_payment_id AND dp.user_id = v_user_id AND dp.deleted_at IS NULL
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'DEBT_PAYMENT_NOT_FOUND';
  END IF;

  SELECT id, person, concept, amount INTO v_debt
  FROM public.debts d
  WHERE d.id = v_payment.debt_id AND d.user_id = v_user_id AND d.deleted_at IS NULL;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'DEBT_NOT_FOUND';
  END IF;

  v_amount := COALESCE(p_amount, v_payment.amount);
  IF v_amount IS NULL OR v_amount <= 0 THEN
    RAISE EXCEPTION 'AMOUNT_MUST_BE_POSITIVE';
  END IF;

  v_account_id := COALESCE(p_account_id, v_payment.account_id);
  v_method := COALESCE(p_payment_method, v_payment.payment_method, CASE WHEN v_account_id IS NULL THEN 'cash' ELSE 'transfer' END);

  IF COALESCE(p_clear_transfer_target, false) THEN
    v_transfer_to := NULL;
  ELSE
    v_transfer_to := COALESCE(p_transfer_to_account_id, v_payment.transfer_to_account_id);
  END IF;

  IF v_transfer_to IS NOT NULL THEN
    IF v_method <> 'transfer' OR v_account_id IS NULL OR v_transfer_to = v_account_id THEN
      RAISE EXCEPTION 'INVALID_TRANSFER_TARGET';
    END IF;
    SELECT EXISTS (
      SELECT 1 FROM public.accounts a
      WHERE a.id = v_transfer_to AND a.user_id = v_user_id AND a.deleted_at IS NULL
    ) INTO v_transfer_exists;
    IF NOT v_transfer_exists THEN
      RAISE EXCEPTION 'INVALID_TRANSFER_TARGET';
    END IF;
    IF p_external_payee IS NOT NULL AND p_external_payee <> 'null'::jsonb THEN
      RAISE EXCEPTION 'EXTERNAL_PAYEE_NOT_ALLOWED_WITH_TRANSFER_TARGET';
    END IF;
    v_payee := NULL;
  ELSE
    IF p_external_payee IS NOT NULL AND p_external_payee <> 'null'::jsonb THEN
      v_payee := public.mcp_validate_external_payee(p_external_payee, v_method);
    ELSIF COALESCE(p_clear_external_payee, false) THEN
      v_payee := NULL;
    ELSIF v_method <> 'transfer' THEN
      v_payee := NULL;
    ELSE
      v_payee := v_payment.external_payee;
    END IF;
  END IF;

  PERFORM public.mcp_validate_payment_method(v_user_id, v_account_id, v_method);

  IF COALESCE(p_clear_note, false) THEN
    v_note := NULL;
  ELSIF p_note IS NOT NULL THEN
    v_note := LEFT(p_note, 500);
  ELSE
    v_note := v_payment.note;
  END IF;

  UPDATE public.debt_payments
  SET amount = pg_catalog.round(v_amount, 2),
      date = COALESCE(p_date, date),
      account_id = v_account_id,
      payment_method = v_method,
      note = v_note,
      transfer_to_account_id = v_transfer_to,
      external_payee = v_payee
  WHERE id = p_payment_id AND user_id = v_user_id
  RETURNING * INTO v_payment;

  SELECT COALESCE(SUM(dp.amount), 0) INTO v_paid_total
  FROM public.debt_payments dp
  WHERE dp.user_id = v_user_id AND dp.debt_id = v_payment.debt_id AND dp.deleted_at IS NULL;

  v_res := pg_catalog.jsonb_build_object(
    'id', v_payment.id,
    'payment_id', v_payment.id,
    'debt_id', v_payment.debt_id,
    'person', v_debt.person,
    'amount', v_payment.amount,
    'date', v_payment.date,
    'note', v_payment.note,
    'payment_method', v_payment.payment_method,
    'account_id', v_payment.account_id,
    'transfer_to_account_id', v_payment.transfer_to_account_id,
    'external_payee', v_payment.external_payee,
    'paid_amount', pg_catalog.round(v_paid_total, 2),
    'remaining_amount', GREATEST(0, pg_catalog.round(v_debt.amount - v_paid_total, 2))
  );

  PERFORM public.mcp_save_idempotency(v_user_id, 'update_debt_payment', p_idempotency_key, v_res);
  RETURN v_res;
END;
$$;

REVOKE ALL ON FUNCTION public.mcp_update_debt_payment(UUID, TEXT, UUID, NUMERIC, TIMESTAMPTZ, UUID, TEXT, TEXT, UUID, JSONB, BOOLEAN, BOOLEAN, BOOLEAN) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mcp_update_debt_payment(UUID, TEXT, UUID, NUMERIC, TIMESTAMPTZ, UUID, TEXT, TEXT, UUID, JSONB, BOOLEAN, BOOLEAN, BOOLEAN) TO service_role;

-- ----------------------------------------------------------------------------
-- MV-2.3 — Papelera MCP: carpetas de metas, listado y restauración
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.mcp_prepare_soft_delete(
  p_grant_id UUID,
  p_entity_type TEXT,
  p_entity_id UUID,
  p_token_hash TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id UUID;
  v_preview JSONB;
  v_fixed_id UUID;
BEGIN
  PERFORM pg_catalog.set_config('statement_timeout', '3000ms', true);
  v_user_id := public.mcp_assert_grant_context(p_grant_id, 'mcp:delete:soft', true);

  IF p_entity_type = 'account' THEN
    RAISE EXCEPTION 'ACCOUNT_SOFT_DELETE_NOT_ALLOWED';
  END IF;
  IF p_entity_type NOT IN ('transaction', 'fixed_item', 'goal', 'goal_folder', 'debt', 'debt_payment') THEN
    RAISE EXCEPTION 'INVALID_ENTITY_TYPE';
  END IF;

  IF p_entity_type = 'transaction' THEN
    SELECT t.fixed_id,
           pg_catalog.jsonb_build_object(
             'entity_type', 'transaction',
             'id', t.id,
             'concept', t.concept,
             'category', t.category,
             'amount', t.amount,
             'date', t.date
           )
    INTO v_fixed_id, v_preview
    FROM public.transactions t
    WHERE t.id = p_entity_id AND t.user_id = v_user_id AND t.deleted_at IS NULL;

    IF NOT FOUND THEN RAISE EXCEPTION 'ENTITY_NOT_FOUND'; END IF;
    IF v_fixed_id IS NOT NULL THEN RAISE EXCEPTION 'SCHEDULED_TX_IMMUTABLE'; END IF;

  ELSIF p_entity_type = 'fixed_item' THEN
    SELECT pg_catalog.jsonb_build_object(
      'entity_type', 'fixed_item', 'id', f.id, 'concept', f.concept, 'amount', f.amount, 'frequency', f.frequency
    ) INTO v_preview
    FROM public.fixed_items f
    WHERE f.id = p_entity_id AND f.user_id = v_user_id AND f.deleted_at IS NULL;
    IF NOT FOUND THEN RAISE EXCEPTION 'ENTITY_NOT_FOUND'; END IF;

  ELSIF p_entity_type = 'goal' THEN
    SELECT pg_catalog.jsonb_build_object(
      'entity_type', 'goal', 'id', g.id, 'name', g.name, 'saved', COALESCE(g.saved, 0), 'target', g.target
    ) INTO v_preview
    FROM public.goals g
    WHERE g.id = p_entity_id AND g.user_id = v_user_id AND g.deleted_at IS NULL;
    IF NOT FOUND THEN RAISE EXCEPTION 'ENTITY_NOT_FOUND'; END IF;

  ELSIF p_entity_type = 'goal_folder' THEN
    SELECT pg_catalog.jsonb_build_object(
      'entity_type', 'goal_folder', 'id', gf.id, 'name', gf.name, 'parent_id', gf.parent_id
    ) INTO v_preview
    FROM public.goal_folders gf
    WHERE gf.id = p_entity_id AND gf.user_id = v_user_id AND gf.deleted_at IS NULL;
    IF NOT FOUND THEN RAISE EXCEPTION 'ENTITY_NOT_FOUND'; END IF;

  ELSIF p_entity_type = 'debt' THEN
    SELECT pg_catalog.jsonb_build_object(
      'entity_type', 'debt', 'id', d.id, 'person', d.person, 'concept', d.concept, 'amount', d.amount
    ) INTO v_preview
    FROM public.debts d
    WHERE d.id = p_entity_id AND d.user_id = v_user_id AND d.deleted_at IS NULL;
    IF NOT FOUND THEN RAISE EXCEPTION 'ENTITY_NOT_FOUND'; END IF;

  ELSIF p_entity_type = 'debt_payment' THEN
    SELECT pg_catalog.jsonb_build_object(
      'entity_type', 'debt_payment', 'id', dp.id, 'debt_id', dp.debt_id, 'amount', dp.amount, 'date', dp.date
    ) INTO v_preview
    FROM public.debt_payments dp
    WHERE dp.id = p_entity_id AND dp.user_id = v_user_id AND dp.deleted_at IS NULL;
    IF NOT FOUND THEN RAISE EXCEPTION 'ENTITY_NOT_FOUND'; END IF;
  END IF;

  INSERT INTO public.mcp_delete_confirmations (
    token_hash, user_id, grant_id, entity_type, entity_id, preview, expires_at
  )
  VALUES (
    p_token_hash, v_user_id, p_grant_id, p_entity_type, p_entity_id, v_preview,
    pg_catalog.now() + INTERVAL '120 seconds'
  );

  RETURN pg_catalog.jsonb_build_object(
    'preview', v_preview,
    'expires_in_seconds', 120,
    'recoverable_days', 30
  );
END;
$$;

REVOKE ALL ON FUNCTION public.mcp_prepare_soft_delete(UUID, TEXT, UUID, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mcp_prepare_soft_delete(UUID, TEXT, UUID, TEXT) TO service_role;

CREATE OR REPLACE FUNCTION public.mcp_confirm_soft_delete(
  p_grant_id UUID,
  p_token_hash TEXT,
  p_idempotency_key TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id UUID;
  v_cached JSONB;
  v_conf RECORD;
  v_now TIMESTAMPTZ := pg_catalog.now();
  v_affected INTEGER := 0;
  v_res JSONB;
BEGIN
  PERFORM pg_catalog.set_config('statement_timeout', '3000ms', true);
  v_user_id := public.mcp_assert_grant_context(p_grant_id, 'mcp:delete:soft', true);
  v_cached := public.mcp_check_idempotency(v_user_id, 'confirm_soft_delete', p_idempotency_key);
  IF v_cached IS NOT NULL THEN
    RETURN v_cached;
  END IF;

  UPDATE public.mcp_delete_confirmations
  SET used_at = v_now
  WHERE token_hash = p_token_hash
    AND user_id = v_user_id
    AND grant_id = p_grant_id
    AND used_at IS NULL
    AND expires_at > v_now
  RETURNING entity_type, entity_id, preview INTO v_conf;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'INVALID_OR_EXPIRED_CONFIRMATION';
  END IF;

  IF v_conf.entity_type = 'transaction' THEN
    UPDATE public.transactions
    SET deleted_at = v_now, updated_at = v_now
    WHERE id = v_conf.entity_id AND user_id = v_user_id AND deleted_at IS NULL AND fixed_id IS NULL;
    GET DIAGNOSTICS v_affected = ROW_COUNT;

  ELSIF v_conf.entity_type = 'fixed_item' THEN
    UPDATE public.fixed_items
    SET deleted_at = v_now, updated_at = v_now
    WHERE id = v_conf.entity_id AND user_id = v_user_id AND deleted_at IS NULL;
    GET DIAGNOSTICS v_affected = ROW_COUNT;

  ELSIF v_conf.entity_type = 'goal' THEN
    UPDATE public.goals
    SET deleted_at = v_now, updated_at = v_now
    WHERE id = v_conf.entity_id AND user_id = v_user_id AND deleted_at IS NULL;
    GET DIAGNOSTICS v_affected = ROW_COUNT;

  ELSIF v_conf.entity_type = 'goal_folder' THEN
    UPDATE public.goal_folders
    SET deleted_at = v_now, updated_at = v_now
    WHERE id = v_conf.entity_id AND user_id = v_user_id AND deleted_at IS NULL;
    GET DIAGNOSTICS v_affected = ROW_COUNT;

    IF v_affected > 0 THEN
      UPDATE public.goals
      SET folder_id = NULL, updated_at = v_now
      WHERE folder_id = v_conf.entity_id AND user_id = v_user_id AND deleted_at IS NULL;

      UPDATE public.goal_folders
      SET parent_id = NULL, updated_at = v_now
      WHERE parent_id = v_conf.entity_id AND user_id = v_user_id AND deleted_at IS NULL;
    END IF;

  ELSIF v_conf.entity_type = 'debt' THEN
    UPDATE public.debts
    SET deleted_at = v_now, updated_at = v_now
    WHERE id = v_conf.entity_id AND user_id = v_user_id AND deleted_at IS NULL;
    GET DIAGNOSTICS v_affected = ROW_COUNT;

    UPDATE public.debt_payments
    SET deleted_at = v_now
    WHERE debt_id = v_conf.entity_id AND user_id = v_user_id AND deleted_at IS NULL;

  ELSIF v_conf.entity_type = 'debt_payment' THEN
    UPDATE public.debt_payments
    SET deleted_at = v_now
    WHERE id = v_conf.entity_id AND user_id = v_user_id AND deleted_at IS NULL;
    GET DIAGNOSTICS v_affected = ROW_COUNT;
  ELSE
    RAISE EXCEPTION 'INVALID_ENTITY_TYPE';
  END IF;

  IF v_affected = 0 THEN
    RAISE EXCEPTION 'ENTITY_ALREADY_DELETED_OR_MISSING';
  END IF;

  v_res := pg_catalog.jsonb_build_object(
    'status', 'soft_deleted',
    'entity_type', v_conf.entity_type,
    'entity_id', v_conf.entity_id,
    'deleted_at', v_now,
    'purge_after_days', 30,
    'preview', v_conf.preview
  );

  PERFORM public.mcp_save_idempotency(v_user_id, 'confirm_soft_delete', p_idempotency_key, v_res);
  RETURN v_res;
END;
$$;

REVOKE ALL ON FUNCTION public.mcp_confirm_soft_delete(UUID, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mcp_confirm_soft_delete(UUID, TEXT, TEXT) TO service_role;

CREATE OR REPLACE FUNCTION public.mcp_restore_trash_item(
  p_grant_id UUID,
  p_idempotency_key TEXT,
  p_entity_type TEXT,
  p_entity_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id UUID;
  v_cached JSONB;
  v_affected INTEGER := 0;
  v_debt_id UUID;
  v_res JSONB;
BEGIN
  PERFORM pg_catalog.set_config('statement_timeout', '3000ms', true);
  v_user_id := public.mcp_assert_grant_context(p_grant_id, 'mcp:delete:soft', true);
  v_cached := public.mcp_check_idempotency(v_user_id, 'restore_trash_item', p_idempotency_key);
  IF v_cached IS NOT NULL THEN
    RETURN v_cached;
  END IF;

  IF p_entity_type = 'account' THEN
    RAISE EXCEPTION 'INVALID_ENTITY_TYPE';
  END IF;
  IF p_entity_type NOT IN ('transaction', 'fixed_item', 'goal', 'goal_folder', 'debt', 'debt_payment') THEN
    RAISE EXCEPTION 'INVALID_ENTITY_TYPE';
  END IF;

  IF p_entity_type = 'transaction' THEN
    UPDATE public.transactions
    SET deleted_at = NULL, updated_at = pg_catalog.now()
    WHERE id = p_entity_id AND user_id = v_user_id AND deleted_at IS NOT NULL;
    GET DIAGNOSTICS v_affected = ROW_COUNT;

  ELSIF p_entity_type = 'fixed_item' THEN
    UPDATE public.fixed_items
    SET deleted_at = NULL, updated_at = pg_catalog.now()
    WHERE id = p_entity_id AND user_id = v_user_id AND deleted_at IS NOT NULL;
    GET DIAGNOSTICS v_affected = ROW_COUNT;

  ELSIF p_entity_type = 'goal' THEN
    UPDATE public.goals
    SET deleted_at = NULL, updated_at = pg_catalog.now()
    WHERE id = p_entity_id AND user_id = v_user_id AND deleted_at IS NOT NULL;
    GET DIAGNOSTICS v_affected = ROW_COUNT;

  ELSIF p_entity_type = 'goal_folder' THEN
    UPDATE public.goal_folders
    SET deleted_at = NULL, updated_at = pg_catalog.now()
    WHERE id = p_entity_id AND user_id = v_user_id AND deleted_at IS NOT NULL;
    GET DIAGNOSTICS v_affected = ROW_COUNT;

  ELSIF p_entity_type = 'debt' THEN
    UPDATE public.debts
    SET deleted_at = NULL, updated_at = pg_catalog.now()
    WHERE id = p_entity_id AND user_id = v_user_id AND deleted_at IS NOT NULL;
    GET DIAGNOSTICS v_affected = ROW_COUNT;

    UPDATE public.debt_payments
    SET deleted_at = NULL
    WHERE debt_id = p_entity_id AND user_id = v_user_id AND deleted_at IS NOT NULL;

  ELSIF p_entity_type = 'debt_payment' THEN
    SELECT dp.debt_id INTO v_debt_id
    FROM public.debt_payments dp
    WHERE dp.id = p_entity_id AND dp.user_id = v_user_id AND dp.deleted_at IS NOT NULL;

    IF v_debt_id IS NOT NULL THEN
      UPDATE public.debts
      SET deleted_at = NULL, updated_at = pg_catalog.now()
      WHERE id = v_debt_id AND user_id = v_user_id AND deleted_at IS NOT NULL;

      UPDATE public.debt_payments
      SET deleted_at = NULL
      WHERE id = p_entity_id AND user_id = v_user_id AND deleted_at IS NOT NULL;
      GET DIAGNOSTICS v_affected = ROW_COUNT;
    END IF;
  END IF;

  IF v_affected = 0 THEN
    RAISE EXCEPTION 'ENTITY_NOT_FOUND';
  END IF;

  v_res := pg_catalog.jsonb_build_object(
    'status', 'restored',
    'restored', true,
    'entity_type', p_entity_type,
    'entity_id', p_entity_id
  );

  PERFORM public.mcp_save_idempotency(v_user_id, 'restore_trash_item', p_idempotency_key, v_res);
  RETURN v_res;
END;
$$;

REVOKE ALL ON FUNCTION public.mcp_restore_trash_item(UUID, TEXT, TEXT, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mcp_restore_trash_item(UUID, TEXT, TEXT, UUID) TO service_role;

-- ----------------------------------------------------------------------------
-- Papelera de la interfaz humana (authenticated + is_mfa_compliant())
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.list_soft_deleted_items()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_cutoff TIMESTAMPTZ := pg_catalog.now() - INTERVAL '30 days';
  v_items JSONB;
BEGIN
  IF v_user_id IS NULL OR NOT public.is_mfa_compliant() THEN
    RAISE EXCEPTION 'UNAUTHORIZED';
  END IF;

  SELECT COALESCE(pg_catalog.jsonb_agg(sub.item), '[]'::jsonb)
  INTO v_items
  FROM (
    SELECT t.deleted_at AS sort_at, pg_catalog.jsonb_build_object(
      'entity_type', 'transaction',
      'entity_id', t.id,
      'title', t.concept,
      'subtitle', t.category,
      'amount', t.amount,
      'deleted_at', t.deleted_at,
      'days_remaining', GREATEST(0, pg_catalog.ceil(EXTRACT(EPOCH FROM ((t.deleted_at + INTERVAL '30 days') - pg_catalog.now())) / 86400.0)::int)
    ) AS item
    FROM public.transactions t
    WHERE t.user_id = v_user_id AND t.deleted_at IS NOT NULL AND t.deleted_at >= v_cutoff

    UNION ALL

    SELECT f.deleted_at AS sort_at, pg_catalog.jsonb_build_object(
      'entity_type', 'fixed_item',
      'entity_id', f.id,
      'title', f.concept,
      'subtitle', f.category,
      'amount', f.amount,
      'deleted_at', f.deleted_at,
      'days_remaining', GREATEST(0, pg_catalog.ceil(EXTRACT(EPOCH FROM ((f.deleted_at + INTERVAL '30 days') - pg_catalog.now())) / 86400.0)::int)
    ) AS item
    FROM public.fixed_items f
    WHERE f.user_id = v_user_id AND f.deleted_at IS NOT NULL AND f.deleted_at >= v_cutoff

    UNION ALL

    SELECT g.deleted_at AS sort_at, pg_catalog.jsonb_build_object(
      'entity_type', 'goal',
      'entity_id', g.id,
      'title', g.name,
      'subtitle', 'Meta de ahorro',
      'amount', COALESCE(g.saved, 0),
      'deleted_at', g.deleted_at,
      'days_remaining', GREATEST(0, pg_catalog.ceil(EXTRACT(EPOCH FROM ((g.deleted_at + INTERVAL '30 days') - pg_catalog.now())) / 86400.0)::int)
    ) AS item
    FROM public.goals g
    WHERE g.user_id = v_user_id AND g.deleted_at IS NOT NULL AND g.deleted_at >= v_cutoff

    UNION ALL

    SELECT gf.deleted_at AS sort_at, pg_catalog.jsonb_build_object(
      'entity_type', 'goal_folder',
      'entity_id', gf.id,
      'title', gf.name,
      'subtitle', 'Carpeta de metas',
      'amount', NULL,
      'deleted_at', gf.deleted_at,
      'days_remaining', GREATEST(0, pg_catalog.ceil(EXTRACT(EPOCH FROM ((gf.deleted_at + INTERVAL '30 days') - pg_catalog.now())) / 86400.0)::int)
    ) AS item
    FROM public.goal_folders gf
    WHERE gf.user_id = v_user_id AND gf.deleted_at IS NOT NULL AND gf.deleted_at >= v_cutoff

    UNION ALL

    SELECT d.deleted_at AS sort_at, pg_catalog.jsonb_build_object(
      'entity_type', 'debt',
      'entity_id', d.id,
      'title', d.person || ' — ' || d.concept,
      'subtitle', CASE WHEN COALESCE(d.note, '') LIKE '%[yo_debo]%' THEN 'Deuda por pagar' ELSE 'Deuda por cobrar' END,
      'amount', d.amount,
      'deleted_at', d.deleted_at,
      'days_remaining', GREATEST(0, pg_catalog.ceil(EXTRACT(EPOCH FROM ((d.deleted_at + INTERVAL '30 days') - pg_catalog.now())) / 86400.0)::int)
    ) AS item
    FROM public.debts d
    WHERE d.user_id = v_user_id AND d.deleted_at IS NOT NULL AND d.deleted_at >= v_cutoff

    UNION ALL

    SELECT dp.deleted_at AS sort_at, pg_catalog.jsonb_build_object(
      'entity_type', 'debt_payment',
      'entity_id', dp.id,
      'title', 'Abono (' || COALESCE(d.person, 'Deuda') || ')',
      'subtitle', COALESCE(d.concept, 'Pago de deuda'),
      'amount', dp.amount,
      'deleted_at', dp.deleted_at,
      'days_remaining', GREATEST(0, pg_catalog.ceil(EXTRACT(EPOCH FROM ((dp.deleted_at + INTERVAL '30 days') - pg_catalog.now())) / 86400.0)::int)
    ) AS item
    FROM public.debt_payments dp
    LEFT JOIN public.debts d ON d.id = dp.debt_id AND d.user_id = v_user_id
    WHERE dp.user_id = v_user_id AND dp.deleted_at IS NOT NULL AND dp.deleted_at >= v_cutoff

    ORDER BY sort_at DESC
    LIMIT 100
  ) sub;

  RETURN v_items;
END;
$$;

REVOKE ALL ON FUNCTION public.list_soft_deleted_items() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.list_soft_deleted_items() TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.restore_soft_deleted_item(
  p_entity_type TEXT,
  p_entity_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_affected INTEGER := 0;
  v_debt_id UUID;
BEGIN
  IF v_user_id IS NULL OR NOT public.is_mfa_compliant() THEN
    RAISE EXCEPTION 'UNAUTHORIZED';
  END IF;

  IF p_entity_type = 'transaction' THEN
    UPDATE public.transactions
    SET deleted_at = NULL, updated_at = pg_catalog.now()
    WHERE id = p_entity_id AND user_id = v_user_id AND deleted_at IS NOT NULL;
    GET DIAGNOSTICS v_affected = ROW_COUNT;

  ELSIF p_entity_type = 'fixed_item' THEN
    UPDATE public.fixed_items
    SET deleted_at = NULL, updated_at = pg_catalog.now()
    WHERE id = p_entity_id AND user_id = v_user_id AND deleted_at IS NOT NULL;
    GET DIAGNOSTICS v_affected = ROW_COUNT;

  ELSIF p_entity_type = 'goal' THEN
    UPDATE public.goals
    SET deleted_at = NULL, updated_at = pg_catalog.now()
    WHERE id = p_entity_id AND user_id = v_user_id AND deleted_at IS NOT NULL;
    GET DIAGNOSTICS v_affected = ROW_COUNT;

  ELSIF p_entity_type = 'goal_folder' THEN
    UPDATE public.goal_folders
    SET deleted_at = NULL, updated_at = pg_catalog.now()
    WHERE id = p_entity_id AND user_id = v_user_id AND deleted_at IS NOT NULL;
    GET DIAGNOSTICS v_affected = ROW_COUNT;

  ELSIF p_entity_type = 'debt' THEN
    UPDATE public.debts
    SET deleted_at = NULL, updated_at = pg_catalog.now()
    WHERE id = p_entity_id AND user_id = v_user_id AND deleted_at IS NOT NULL;
    GET DIAGNOSTICS v_affected = ROW_COUNT;

    UPDATE public.debt_payments
    SET deleted_at = NULL
    WHERE debt_id = p_entity_id AND user_id = v_user_id AND deleted_at IS NOT NULL;

  ELSIF p_entity_type = 'debt_payment' THEN
    SELECT dp.debt_id INTO v_debt_id
    FROM public.debt_payments dp
    WHERE dp.id = p_entity_id AND dp.user_id = v_user_id AND dp.deleted_at IS NOT NULL;

    IF v_debt_id IS NOT NULL THEN
      UPDATE public.debts
      SET deleted_at = NULL, updated_at = pg_catalog.now()
      WHERE id = v_debt_id AND user_id = v_user_id AND deleted_at IS NOT NULL;

      UPDATE public.debt_payments
      SET deleted_at = NULL
      WHERE id = p_entity_id AND user_id = v_user_id AND deleted_at IS NOT NULL;
      GET DIAGNOSTICS v_affected = ROW_COUNT;
    END IF;

  ELSE
    RAISE EXCEPTION 'INVALID_ENTITY_TYPE';
  END IF;

  IF v_affected = 0 THEN
    RAISE EXCEPTION 'ENTITY_NOT_FOUND';
  END IF;

  RETURN pg_catalog.jsonb_build_object(
    'restored', true,
    'entity_type', p_entity_type,
    'entity_id', p_entity_id
  );
END;
$$;

REVOKE ALL ON FUNCTION public.restore_soft_deleted_item(TEXT, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.restore_soft_deleted_item(TEXT, UUID) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.purge_soft_deleted_item(
  p_entity_type TEXT,
  p_entity_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_affected INTEGER := 0;
BEGIN
  IF v_user_id IS NULL OR NOT public.is_mfa_compliant() THEN
    RAISE EXCEPTION 'UNAUTHORIZED';
  END IF;

  IF p_entity_type = 'transaction' THEN
    DELETE FROM public.transactions
    WHERE id = p_entity_id AND user_id = v_user_id AND deleted_at IS NOT NULL;
    GET DIAGNOSTICS v_affected = ROW_COUNT;

  ELSIF p_entity_type = 'fixed_item' THEN
    DELETE FROM public.fixed_items
    WHERE id = p_entity_id AND user_id = v_user_id AND deleted_at IS NOT NULL;
    GET DIAGNOSTICS v_affected = ROW_COUNT;

  ELSIF p_entity_type = 'goal' THEN
    DELETE FROM public.goals
    WHERE id = p_entity_id AND user_id = v_user_id AND deleted_at IS NOT NULL;
    GET DIAGNOSTICS v_affected = ROW_COUNT;

  ELSIF p_entity_type = 'goal_folder' THEN
    DELETE FROM public.goal_folders
    WHERE id = p_entity_id AND user_id = v_user_id AND deleted_at IS NOT NULL;
    GET DIAGNOSTICS v_affected = ROW_COUNT;

  ELSIF p_entity_type = 'debt' THEN
    DELETE FROM public.debts
    WHERE id = p_entity_id AND user_id = v_user_id AND deleted_at IS NOT NULL;
    GET DIAGNOSTICS v_affected = ROW_COUNT;

  ELSIF p_entity_type = 'debt_payment' THEN
    DELETE FROM public.debt_payments
    WHERE id = p_entity_id AND user_id = v_user_id AND deleted_at IS NOT NULL;
    GET DIAGNOSTICS v_affected = ROW_COUNT;

  ELSE
    RAISE EXCEPTION 'INVALID_ENTITY_TYPE';
  END IF;

  IF v_affected = 0 THEN
    RAISE EXCEPTION 'ENTITY_NOT_FOUND';
  END IF;

  RETURN pg_catalog.jsonb_build_object(
    'purged', true,
    'entity_type', p_entity_type,
    'entity_id', p_entity_id
  );
END;
$$;

REVOKE ALL ON FUNCTION public.purge_soft_deleted_item(TEXT, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.purge_soft_deleted_item(TEXT, UUID) TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';
