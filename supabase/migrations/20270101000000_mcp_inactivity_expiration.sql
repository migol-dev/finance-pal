-- ============================================================================
-- Configurable MCP Inactivity Expiration (1 day, 7 days, 30 days)
-- Target: PostgreSQL 17 (Supabase)
-- NOTE: Intentionally idempotent. Never use SET ROLE inside SECURITY DEFINER.
-- ============================================================================

-- 1. Add inactivity_timeout_days column (default 30 for existing grants retrocompatibility)
ALTER TABLE public.mcp_oauth_grants
  ADD COLUMN IF NOT EXISTS inactivity_timeout_days INTEGER NOT NULL DEFAULT 30;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_catalog.pg_constraint
    WHERE conname = 'mcp_oauth_grants_inactivity_days_check'
  ) THEN
    ALTER TABLE public.mcp_oauth_grants
      ADD CONSTRAINT mcp_oauth_grants_inactivity_days_check
      CHECK (inactivity_timeout_days IN (1, 7, 30));
  END IF;
END;
$$;

-- 2. Protect immutable/security columns on mcp_oauth_grants from direct authenticated tampering
CREATE OR REPLACE FUNCTION public.mcp_guard_grant_update()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_role TEXT := COALESCE(pg_catalog.current_setting('request.jwt.claim.role', true), '');
BEGIN
  IF v_role = 'authenticated' THEN
    IF NEW.user_id <> OLD.user_id
       OR NEW.client_id <> OLD.client_id
       OR NEW.resource <> OLD.resource
       OR NEW.aal2_verified_at IS DISTINCT FROM OLD.aal2_verified_at THEN
      RAISE EXCEPTION 'IMMUTABLE_GRANT_FIELD';
    END IF;
    IF OLD.revoked_at IS NOT NULL AND NEW.revoked_at IS NULL THEN
      RAISE EXCEPTION 'CANNOT_UNREVOKE_GRANT';
    END IF;
    IF NEW.inactivity_timeout_days NOT IN (1, 7, 30) THEN
      RAISE EXCEPTION 'INVALID_INACTIVITY_TIMEOUT_DAYS';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.mcp_guard_grant_update() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mcp_guard_grant_update() TO service_role;

DROP TRIGGER IF EXISTS trg_mcp_guard_grant_update ON public.mcp_oauth_grants;
CREATE TRIGGER trg_mcp_guard_grant_update
  BEFORE UPDATE ON public.mcp_oauth_grants
  FOR EACH ROW
  EXECUTE FUNCTION public.mcp_guard_grant_update();

-- 3. Update mcp_assert_grant_context to enforce sliding inactivity timeout BEFORE touching last_used_at
CREATE OR REPLACE FUNCTION public.mcp_assert_grant_context(
  p_grant_id UUID,
  p_required_scope TEXT,
  p_require_write BOOLEAN DEFAULT false
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_grant RECORD;
  v_mcp_enabled BOOLEAN;
  v_aal TEXT;
  v_now TIMESTAMPTZ := pg_catalog.now();
  v_last_activity TIMESTAMPTZ;
  v_timeout_days INTEGER;
BEGIN
  PERFORM pg_catalog.set_config('statement_timeout', '3000ms', true);

  IF p_grant_id IS NULL THEN
    RAISE EXCEPTION 'GRANT_NOT_FOUND_OR_REVOKED';
  END IF;

  SELECT g.id, g.user_id, g.scopes, g.read_only, g.aal2_verified_at,
         g.revoked_at, g.last_used_at, g.created_at, g.inactivity_timeout_days
  INTO v_grant
  FROM public.mcp_oauth_grants g
  WHERE g.id = p_grant_id;

  IF NOT FOUND OR v_grant.revoked_at IS NOT NULL THEN
    RAISE EXCEPTION 'GRANT_NOT_FOUND_OR_REVOKED';
  END IF;

  v_timeout_days := COALESCE(v_grant.inactivity_timeout_days, 30);
  v_last_activity := COALESCE(v_grant.last_used_at, v_grant.created_at);
  IF v_last_activity + pg_catalog.make_interval(days => v_timeout_days) <= v_now THEN
    RAISE EXCEPTION 'GRANT_EXPIRED_INACTIVITY';
  END IF;

  SELECT COALESCE(us.mcp_enabled, true)
  INTO v_mcp_enabled
  FROM public.user_settings us
  WHERE us.user_id = v_grant.user_id;

  IF v_mcp_enabled IS FALSE THEN
    RAISE EXCEPTION 'MCP_DISABLED_BY_USER';
  END IF;

  -- Strictly derive AAL from database grant verification timestamp (no claim forging)
  v_aal := CASE WHEN v_grant.aal2_verified_at IS NOT NULL THEN 'aal2' ELSE 'aal1' END;
  PERFORM pg_catalog.set_config('request.jwt.claim.sub', v_grant.user_id::text, true);
  PERFORM pg_catalog.set_config('request.jwt.claim.role', 'authenticated', true);
  PERFORM pg_catalog.set_config(
    'request.jwt.claims',
    pg_catalog.jsonb_build_object(
      'sub', v_grant.user_id::text,
      'role', 'authenticated',
      'aal', v_aal
    )::text,
    true
  );

  IF NOT public.is_mfa_compliant() THEN
    RAISE EXCEPTION 'MFA_AAL2_REQUIRED';
  END IF;

  IF p_require_write AND v_grant.read_only THEN
    RAISE EXCEPTION 'READ_ONLY_MODE_ACTIVE';
  END IF;

  IF p_required_scope IS NOT NULL AND NOT (p_required_scope = ANY(v_grant.scopes)) THEN
    RAISE EXCEPTION 'INSUFFICIENT_SCOPE:%', p_required_scope;
  END IF;

  UPDATE public.mcp_oauth_grants
  SET last_used_at = v_now
  WHERE id = p_grant_id;

  RETURN v_grant.user_id;
END;
$$;

REVOKE ALL ON FUNCTION public.mcp_assert_grant_context(UUID, TEXT, BOOLEAN) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mcp_assert_grant_context(UUID, TEXT, BOOLEAN) TO service_role;

-- 4. Dedicated session check & commit-safe revocation RPC for api/mcp.ts
--    Returns JSONB instead of raising so revocation UPDATE commits immediately.
CREATE OR REPLACE FUNCTION public.mcp_touch_and_assert_grant_active(
  p_grant_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_now TIMESTAMPTZ := pg_catalog.now();
  v_grant RECORD;
  v_timeout_days INTEGER;
  v_last_activity TIMESTAMPTZ;
  v_mcp_enabled BOOLEAN := true;
BEGIN
  PERFORM pg_catalog.set_config('statement_timeout', '3000ms', true);

  IF p_grant_id IS NULL THEN
    RETURN pg_catalog.jsonb_build_object('active', false, 'reason', 'not_found');
  END IF;

  SELECT g.id, g.user_id, g.client_id, g.revoked_at,
         g.last_used_at, g.created_at, g.inactivity_timeout_days
  INTO v_grant
  FROM public.mcp_oauth_grants g
  WHERE g.id = p_grant_id
  FOR UPDATE;

  IF NOT FOUND OR v_grant.revoked_at IS NOT NULL THEN
    RETURN pg_catalog.jsonb_build_object('active', false, 'reason', 'revoked');
  END IF;

  v_timeout_days := COALESCE(v_grant.inactivity_timeout_days, 30);
  v_last_activity := COALESCE(v_grant.last_used_at, v_grant.created_at);
  IF v_last_activity + pg_catalog.make_interval(days => v_timeout_days) <= v_now THEN
    UPDATE public.mcp_refresh_tokens
    SET revoked_at = COALESCE(revoked_at, v_now),
        rotated_next_token_enc = NULL
    WHERE grant_id = p_grant_id
      AND (revoked_at IS NULL OR rotated_next_token_enc IS NOT NULL);

    UPDATE public.mcp_oauth_grants
    SET revoked_at = COALESCE(revoked_at, v_now),
        updated_at = v_now
    WHERE id = p_grant_id
      AND revoked_at IS NULL;

    RETURN pg_catalog.jsonb_build_object(
      'active', false,
      'reason', 'inactivity_expired',
      'user_id', v_grant.user_id,
      'client_id', v_grant.client_id,
      'inactivity_timeout_days', v_timeout_days
    );
  END IF;

  SELECT COALESCE(us.mcp_enabled, true)
  INTO v_mcp_enabled
  FROM public.user_settings us
  WHERE us.user_id = v_grant.user_id;

  IF v_mcp_enabled IS FALSE THEN
    RETURN pg_catalog.jsonb_build_object('active', false, 'reason', 'mcp_disabled');
  END IF;

  UPDATE public.mcp_oauth_grants
  SET last_used_at = v_now
  WHERE id = p_grant_id;

  RETURN pg_catalog.jsonb_build_object(
    'active', true,
    'inactivity_timeout_days', v_timeout_days
  );
END;
$$;

REVOKE ALL ON FUNCTION public.mcp_touch_and_assert_grant_active(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mcp_touch_and_assert_grant_active(UUID) TO service_role;

-- 5. Update atomic refresh rotation: enforce inactivity timeout WITHOUT bumping last_used_at
CREATE OR REPLACE FUNCTION public.mcp_rotate_refresh_token(
  p_token_hash TEXT,
  p_client_id TEXT,
  p_next_token_hash TEXT,
  p_next_token_enc TEXT,
  p_next_expires_at TIMESTAMPTZ,
  p_grace_seconds INTEGER DEFAULT 120
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_now TIMESTAMPTZ := pg_catalog.now();
  v_grace INTEGER;
  v_client_id TEXT;
  v_existing RECORD;
  v_grant RECORD;
  v_mcp_enabled BOOLEAN := true;
  v_timeout_days INTEGER;
  v_last_activity TIMESTAMPTZ;
  v_inactivity_deadline TIMESTAMPTZ;
  v_capped_expires TIMESTAMPTZ;
BEGIN
  PERFORM pg_catalog.set_config('statement_timeout', '3000ms', true);

  v_grace := LEAST(GREATEST(COALESCE(p_grace_seconds, 120), 0), 300);
  v_client_id := NULLIF(pg_catalog.btrim(COALESCE(p_client_id, '')), '');

  SELECT t.token_hash, t.grant_id, t.user_id, t.client_id, t.family_id,
         t.expires_at, t.used_at, t.revoked_at, t.rotated_next_token_enc
  INTO v_existing
  FROM public.mcp_refresh_tokens t
  WHERE t.token_hash = p_token_hash
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN pg_catalog.jsonb_build_object('status', 'not_found');
  END IF;

  IF v_client_id IS NOT NULL AND v_existing.client_id <> v_client_id THEN
    RETURN pg_catalog.jsonb_build_object(
      'status', 'client_mismatch',
      'grant_id', v_existing.grant_id,
      'user_id', v_existing.user_id,
      'client_id', v_existing.client_id
    );
  END IF;

  IF v_existing.revoked_at IS NOT NULL THEN
    UPDATE public.mcp_refresh_tokens
    SET revoked_at = COALESCE(revoked_at, v_now),
        rotated_next_token_enc = NULL
    WHERE family_id = v_existing.family_id
      AND (revoked_at IS NULL OR rotated_next_token_enc IS NOT NULL);

    UPDATE public.mcp_oauth_grants
    SET revoked_at = COALESCE(revoked_at, v_now),
        updated_at = v_now
    WHERE id = v_existing.grant_id
      AND revoked_at IS NULL;

    RETURN pg_catalog.jsonb_build_object(
      'status', 'reuse_revoked',
      'grant_id', v_existing.grant_id,
      'user_id', v_existing.user_id,
      'client_id', v_existing.client_id
    );
  END IF;

  SELECT g.id, g.user_id, g.client_id, g.client_name, g.scopes,
         g.read_only, g.resource, g.aal2_verified_at, g.revoked_at,
         g.last_used_at, g.created_at, g.inactivity_timeout_days
  INTO v_grant
  FROM public.mcp_oauth_grants g
  WHERE g.id = v_existing.grant_id;

  v_timeout_days := COALESCE(v_grant.inactivity_timeout_days, 30);
  v_last_activity := COALESCE(v_grant.last_used_at, v_grant.created_at, v_now);
  v_inactivity_deadline := v_last_activity + pg_catalog.make_interval(days => v_timeout_days);

  IF v_grant.id IS NOT NULL AND v_grant.revoked_at IS NULL AND v_inactivity_deadline <= v_now THEN
    UPDATE public.mcp_refresh_tokens
    SET revoked_at = COALESCE(revoked_at, v_now),
        rotated_next_token_enc = NULL
    WHERE family_id = v_existing.family_id
      AND (revoked_at IS NULL OR rotated_next_token_enc IS NOT NULL);

    UPDATE public.mcp_oauth_grants
    SET revoked_at = COALESCE(revoked_at, v_now),
        updated_at = v_now
    WHERE id = v_existing.grant_id
      AND revoked_at IS NULL;

    RETURN pg_catalog.jsonb_build_object(
      'status', 'inactivity_expired',
      'grant_id', v_existing.grant_id,
      'user_id', v_existing.user_id,
      'client_id', v_existing.client_id
    );
  END IF;

  SELECT COALESCE(us.mcp_enabled, true)
  INTO v_mcp_enabled
  FROM public.user_settings us
  WHERE us.user_id = v_existing.user_id;
  v_mcp_enabled := COALESCE(v_mcp_enabled, true);

  IF v_existing.used_at IS NOT NULL THEN
    IF v_grace > 0
       AND v_existing.used_at >= (v_now - pg_catalog.make_interval(secs => v_grace))
       AND v_existing.rotated_next_token_enc IS NOT NULL THEN
      IF v_grant.id IS NULL OR v_grant.revoked_at IS NOT NULL OR NOT v_mcp_enabled THEN
        RETURN pg_catalog.jsonb_build_object(
          'status', 'grant_revoked_or_disabled',
          'grant_id', v_existing.grant_id,
          'user_id', v_existing.user_id,
          'client_id', v_existing.client_id
        );
      END IF;

      RETURN pg_catalog.jsonb_build_object(
        'status', 'grace_replay',
        'rotated_next_token_enc', v_existing.rotated_next_token_enc,
        'grant', pg_catalog.jsonb_build_object(
          'id', v_grant.id,
          'user_id', v_grant.user_id,
          'client_id', v_grant.client_id,
          'client_name', v_grant.client_name,
          'scopes', v_grant.scopes,
          'read_only', v_grant.read_only,
          'resource', v_grant.resource,
          'aal2_verified_at', v_grant.aal2_verified_at,
          'inactivity_timeout_days', v_timeout_days
        )
      );
    END IF;

    UPDATE public.mcp_refresh_tokens
    SET revoked_at = COALESCE(revoked_at, v_now),
        rotated_next_token_enc = NULL
    WHERE family_id = v_existing.family_id
      AND (revoked_at IS NULL OR rotated_next_token_enc IS NOT NULL);

    UPDATE public.mcp_oauth_grants
    SET revoked_at = COALESCE(revoked_at, v_now),
        updated_at = v_now
    WHERE id = v_existing.grant_id
      AND revoked_at IS NULL;

    RETURN pg_catalog.jsonb_build_object(
      'status', 'reuse_revoked',
      'grant_id', v_existing.grant_id,
      'user_id', v_existing.user_id,
      'client_id', v_existing.client_id
    );
  END IF;

  IF v_existing.expires_at <= v_now THEN
    RETURN pg_catalog.jsonb_build_object(
      'status', 'expired',
      'grant_id', v_existing.grant_id,
      'user_id', v_existing.user_id,
      'client_id', v_existing.client_id
    );
  END IF;

  IF v_grant.id IS NULL OR v_grant.revoked_at IS NOT NULL OR NOT v_mcp_enabled THEN
    RETURN pg_catalog.jsonb_build_object(
      'status', 'grant_revoked_or_disabled',
      'grant_id', v_existing.grant_id,
      'user_id', v_existing.user_id,
      'client_id', v_existing.client_id
    );
  END IF;

  -- Cap next refresh token expiry at the grant's inactivity deadline
  v_capped_expires := LEAST(p_next_expires_at, v_inactivity_deadline);

  UPDATE public.mcp_refresh_tokens
  SET used_at = v_now,
      rotated_next_token_enc = p_next_token_enc
  WHERE token_hash = p_token_hash;

  INSERT INTO public.mcp_refresh_tokens (
    token_hash, grant_id, user_id, client_id, family_id, parent_token_hash, expires_at
  )
  VALUES (
    p_next_token_hash,
    v_grant.id,
    v_grant.user_id,
    v_grant.client_id,
    v_existing.family_id,
    p_token_hash,
    v_capped_expires
  );

  RETURN pg_catalog.jsonb_build_object(
    'status', 'rotated',
    'grant', pg_catalog.jsonb_build_object(
      'id', v_grant.id,
      'user_id', v_grant.user_id,
      'client_id', v_grant.client_id,
      'client_name', v_grant.client_name,
      'scopes', v_grant.scopes,
      'read_only', v_grant.read_only,
      'resource', v_grant.resource,
      'aal2_verified_at', v_grant.aal2_verified_at,
      'inactivity_timeout_days', v_timeout_days
    )
  );
END;
$$;

REVOKE ALL ON FUNCTION public.mcp_rotate_refresh_token(TEXT, TEXT, TEXT, TEXT, TIMESTAMPTZ, INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mcp_rotate_refresh_token(TEXT, TEXT, TEXT, TEXT, TIMESTAMPTZ, INTEGER) TO service_role;

-- 6. Update mcp_cleanup_expired to revoke inactivity-expired grants and their refresh tokens
CREATE OR REPLACE FUNCTION public.mcp_cleanup_expired()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_now TIMESTAMPTZ := pg_catalog.now();
  v_grants_revoked INT := 0;
  v_codes INT := 0;
  v_tokens INT := 0;
  v_grace_cleared INT := 0;
  v_rates INT := 0;
  v_idem INT := 0;
  v_confs INT := 0;
  v_audits INT := 0;
  v_purged INT := 0;
  v_tmp INT := 0;
BEGIN
  WITH expired_grants AS (
    UPDATE public.mcp_oauth_grants
    SET revoked_at = v_now,
        updated_at = v_now
    WHERE revoked_at IS NULL
      AND COALESCE(last_used_at, created_at) + pg_catalog.make_interval(days => COALESCE(inactivity_timeout_days, 30)) <= v_now
    RETURNING id
  )
  UPDATE public.mcp_refresh_tokens t
  SET revoked_at = COALESCE(t.revoked_at, v_now),
      rotated_next_token_enc = NULL
  FROM expired_grants eg
  WHERE t.grant_id = eg.id
    AND (t.revoked_at IS NULL OR t.rotated_next_token_enc IS NOT NULL);
  GET DIAGNOSTICS v_grants_revoked = ROW_COUNT;

  DELETE FROM public.mcp_oauth_codes WHERE expires_at < v_now - INTERVAL '1 day';
  GET DIAGNOSTICS v_codes = ROW_COUNT;

  UPDATE public.mcp_refresh_tokens
  SET rotated_next_token_enc = NULL
  WHERE rotated_next_token_enc IS NOT NULL
    AND (used_at < v_now - INTERVAL '5 minutes' OR revoked_at IS NOT NULL);
  GET DIAGNOSTICS v_grace_cleared = ROW_COUNT;

  DELETE FROM public.mcp_refresh_tokens WHERE expires_at < v_now - INTERVAL '7 days' OR revoked_at < v_now - INTERVAL '7 days';
  GET DIAGNOSTICS v_tokens = ROW_COUNT;

  DELETE FROM public.mcp_rate_limits WHERE window_start < v_now - INTERVAL '2 hours';
  GET DIAGNOSTICS v_rates = ROW_COUNT;

  DELETE FROM public.mcp_idempotency_keys WHERE expires_at < v_now;
  GET DIAGNOSTICS v_idem = ROW_COUNT;

  DELETE FROM public.mcp_delete_confirmations WHERE expires_at < v_now - INTERVAL '1 day';
  GET DIAGNOSTICS v_confs = ROW_COUNT;

  DELETE FROM public.mcp_audit_log WHERE created_at < v_now - INTERVAL '90 days';
  GET DIAGNOSTICS v_audits = ROW_COUNT;

  DELETE FROM public.transactions WHERE deleted_at < v_now - INTERVAL '30 days';
  GET DIAGNOSTICS v_tmp = ROW_COUNT; v_purged := v_purged + v_tmp;
  DELETE FROM public.fixed_items WHERE deleted_at < v_now - INTERVAL '30 days';
  GET DIAGNOSTICS v_tmp = ROW_COUNT; v_purged := v_purged + v_tmp;
  DELETE FROM public.goals WHERE deleted_at < v_now - INTERVAL '30 days';
  GET DIAGNOSTICS v_tmp = ROW_COUNT; v_purged := v_purged + v_tmp;
  DELETE FROM public.debt_payments WHERE deleted_at < v_now - INTERVAL '30 days';
  GET DIAGNOSTICS v_tmp = ROW_COUNT; v_purged := v_purged + v_tmp;
  DELETE FROM public.debts WHERE deleted_at < v_now - INTERVAL '30 days';
  GET DIAGNOSTICS v_tmp = ROW_COUNT; v_purged := v_purged + v_tmp;
  DELETE FROM public.goal_folders WHERE deleted_at < v_now - INTERVAL '30 days';
  GET DIAGNOSTICS v_tmp = ROW_COUNT; v_purged := v_purged + v_tmp;
  DELETE FROM public.accounts WHERE deleted_at < v_now - INTERVAL '30 days';
  GET DIAGNOSTICS v_tmp = ROW_COUNT; v_purged := v_purged + v_tmp;

  RETURN pg_catalog.jsonb_build_object(
    'inactive_grant_tokens_revoked', v_grants_revoked,
    'codes_deleted', v_codes,
    'grace_tokens_cleared', v_grace_cleared,
    'refresh_tokens_deleted', v_tokens,
    'rate_limits_deleted', v_rates,
    'idempotency_deleted', v_idem,
    'confirmations_deleted', v_confs,
    'audit_logs_deleted', v_audits,
    'soft_deleted_records_purged', v_purged
  );
END;
$$;

REVOKE ALL ON FUNCTION public.mcp_cleanup_expired() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mcp_cleanup_expired() TO service_role;
