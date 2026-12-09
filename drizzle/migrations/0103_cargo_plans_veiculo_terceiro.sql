ALTER TABLE public.cv_cargo_plans ADD COLUMN veiculo_terceiro jsonb;
ALTER TABLE public.cv_cargo_plans ALTER COLUMN vehicle_id DROP NOT NULL;
ALTER TABLE public.cv_cargo_plans ADD CONSTRAINT cv_cargo_plans_veiculo_check
  CHECK (
    (vehicle_id IS NOT NULL AND veiculo_terceiro IS NULL)
    OR (vehicle_id IS NULL AND veiculo_terceiro IS NOT NULL AND jsonb_typeof(veiculo_terceiro) = 'object')
  );
COMMENT ON COLUMN public.cv_cargo_plans.veiculo_terceiro IS 'Dados do caminhão de terceiros usado no planejamento (identificação, placa, tipo, eixos, carroceria, medidas internas em cm e capacidade em kg). Preenchido somente quando vehicle_id é nulo.';