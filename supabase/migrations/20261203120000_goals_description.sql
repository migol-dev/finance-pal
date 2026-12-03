-- Fase 1: soporte nativo de description en metas.
-- Se aplica antes del código de UI para que PostgREST acepte el campo
-- y para que los clientes antiguos sigan funcionando sin cambios.

ALTER TABLE public.goals
  ADD COLUMN IF NOT EXISTS description TEXT;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'goals_description_length_check'
      AND conrelid = 'public.goals'::regclass
  ) THEN
    ALTER TABLE public.goals
      ADD CONSTRAINT goals_description_length_check
      CHECK (description IS NULL OR char_length(description) <= 2000);
  END IF;
END $$;

NOTIFY pgrst, 'reload schema';
