-- ============================================================================
-- Atomic Refresh Token Rotation + 120s Concurrency Grace Window
-- Target: PostgreSQL 17 (Supabase)
-- NOTE: Intentionally idempotent. Never use SET ROLE inside SECURITY DEFINER.
-- ============================================================================

ALTER TABLE public.mcp_refresh_tokens
  ADD COLUMN IF NOT EXISTS rotated_next_token_enc TEXT;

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
         g.read_only, g.resource, g.aal2_verified_at, g.revoked_at
  INTO v_grant
  FROM public.mcp_oauth_grants g
  WHERE g.id = v_existing.grant_id;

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
          'aal2_verified_at', v_grant.aal2_verified_at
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
    p_next_expires_at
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
      'aal2_verified_at', v_grant.aal2_verified_at
    )
  );
END;
$$;

REVOKE ALL ON FUNCTION public.mcp_rotate_refresh_token(TEXT, TEXT, TEXT, TEXT, TIMESTAMPTZ, INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mcp_rotate_refresh_token(TEXT, TEXT, TEXT, TEXT, TIMESTAMPTZ, INTEGER) TO service_role;

-- Update cleanup job to also purge ephemeral grace-encrypted refresh tokens after 5 minutes
CREATE OR REPLACE FUNCTION public.mcp_cleanup_expired()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_now TIMESTAMPTZ := pg_catalog.now();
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
