-- ============================================================================
-- Hotfix: asegurar columna updated_at en public.goal_folders en entornos live
-- Idempotente y compatible con PostgreSQL 17 (Supabase)
-- ============================================================================

ALTER TABLE public.goal_folders
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT pg_catalog.now();

UPDATE public.goal_folders
SET updated_at = COALESCE(updated_at, created_at, pg_catalog.now())
WHERE updated_at IS NULL;
