-- SEC-013: persistent distributed rate limiting for Edge Functions.
-- Replaces per-isolate in-memory counters (lost on every cold start) with a
-- Postgres fixed-window counter. The table and RPC are service_role-only.

CREATE TABLE IF NOT EXISTS public.rate_limit_hits (
  bucket_key TEXT NOT NULL,
  window_start TIMESTAMPTZ NOT NULL,
  request_count INTEGER NOT NULL DEFAULT 1 CHECK (request_count > 0),
  expires_at TIMESTAMPTZ NOT NULL,
  PRIMARY KEY (bucket_key, window_start)
);

CREATE INDEX IF NOT EXISTS idx_rate_limit_hits_expires_at
  ON public.rate_limit_hits (expires_at);

ALTER TABLE public.rate_limit_hits ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rate_limit_hits FORCE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.rate_limit_hits FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.rate_limit_hits TO service_role;

CREATE OR REPLACE FUNCTION public.check_rate_limit(
  p_bucket_key TEXT,
  p_window_seconds INTEGER,
  p_max_requests INTEGER
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_window_seconds INTEGER;
  v_max_requests INTEGER;
  v_now TIMESTAMPTZ := pg_catalog.now();
  v_epoch DOUBLE PRECISION;
  v_window_start TIMESTAMPTZ;
  v_reset_at TIMESTAMPTZ;
  v_count INTEGER;
BEGIN
  PERFORM pg_catalog.set_config('statement_timeout', '3000ms', true);

  IF p_bucket_key IS NULL OR pg_catalog.btrim(p_bucket_key) = '' THEN
    RAISE EXCEPTION 'INVALID_RATE_LIMIT_BUCKET';
  END IF;

  v_window_seconds := GREATEST(COALESCE(p_window_seconds, 60), 1);
  v_max_requests := GREATEST(COALESCE(p_max_requests, 1), 1);

  v_epoch := pg_catalog.floor(EXTRACT(EPOCH FROM v_now) / v_window_seconds) * v_window_seconds;
  v_window_start := pg_catalog.to_timestamp(v_epoch);
  v_reset_at := v_window_start + pg_catalog.make_interval(secs => v_window_seconds);

  DELETE FROM public.rate_limit_hits
  WHERE expires_at < v_now;

  INSERT INTO public.rate_limit_hits (bucket_key, window_start, request_count, expires_at)
  VALUES (p_bucket_key, v_window_start, 1, v_reset_at)
  ON CONFLICT (bucket_key, window_start)
  DO UPDATE SET
    request_count = public.rate_limit_hits.request_count + 1,
    expires_at = EXCLUDED.expires_at
  RETURNING request_count INTO v_count;

  RETURN pg_catalog.jsonb_build_object(
    'allowed', v_count <= v_max_requests,
    'remaining', GREATEST(0, v_max_requests - v_count),
    'reset_at', v_reset_at,
    'retry_after_seconds',
      GREATEST(0, pg_catalog.ceil(EXTRACT(EPOCH FROM (v_reset_at - v_now))))::INTEGER
  );
END;
$$;

REVOKE ALL ON FUNCTION public.check_rate_limit(TEXT, INTEGER, INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.check_rate_limit(TEXT, INTEGER, INTEGER) TO service_role;
