ALTER TABLE public.cv_vehicles
  ADD COLUMN IF NOT EXISTS tipo_combustivel text NOT NULL DEFAULT 'diesel';
ALTER TABLE public.cv_vehicles
  ADD CONSTRAINT cv_vehicles_tipo_combustivel_check
  CHECK (tipo_combustivel IN ('diesel','gasolina','etanol','flex','gnv','eletrico','hibrido'));
UPDATE public.cv_vehicles SET tipo_combustivel = 'diesel' WHERE tipo_combustivel <> 'diesel';