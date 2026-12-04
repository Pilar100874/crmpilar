ALTER TABLE public.cv_vehicles
  ADD COLUMN IF NOT EXISTS numero_eixos integer,
  ADD COLUMN IF NOT EXISTS tipo_carroceria text;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'cv_vehicles_numero_eixos_check'
  ) THEN
    ALTER TABLE public.cv_vehicles
      ADD CONSTRAINT cv_vehicles_numero_eixos_check
      CHECK (numero_eixos IS NULL OR (numero_eixos >= 2 AND numero_eixos <= 9));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'cv_vehicles_tipo_carroceria_check'
  ) THEN
    ALTER TABLE public.cv_vehicles
      ADD CONSTRAINT cv_vehicles_tipo_carroceria_check
      CHECK (
        tipo_carroceria IS NULL OR
        tipo_carroceria IN ('bau', 'bitrem', 'carroceria', 'conteiner', 'graneleiro', 'tanque')
      );
  END IF;
END $$;