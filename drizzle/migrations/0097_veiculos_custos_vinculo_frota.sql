ALTER TABLE public.veiculos_custos
  ADD COLUMN IF NOT EXISTS categoria_veiculo text,
  ADD COLUMN IF NOT EXISTS numero_eixos integer;

UPDATE public.veiculos_custos SET
  numero_eixos = COALESCE(LEAST(9, GREATEST(2, (substring(tipo_veiculo from '^(\d+)Axles'))::int)), 2),
  categoria_veiculo = CASE
    WHEN tipo_veiculo LIKE '%Truck' THEN 'truck'
    WHEN tipo_veiculo LIKE '%Auto' THEN 'carro'
    ELSE 'outro' END
WHERE categoria_veiculo IS NULL;

ALTER TABLE public.veiculos_custos
  ADD CONSTRAINT veiculos_custos_categoria_check CHECK (categoria_veiculo IS NULL OR categoria_veiculo IN ('carro','vuc','truck','carreta','outro')),
  ADD CONSTRAINT veiculos_custos_eixos_check CHECK (numero_eixos IS NULL OR numero_eixos BETWEEN 2 AND 9);

ALTER TABLE public.veiculos_custos DROP CONSTRAINT IF EXISTS veiculos_custos_unique;
CREATE UNIQUE INDEX IF NOT EXISTS veiculos_custos_vinculo_unico
  ON public.veiculos_custos (estabelecimento_id, categoria_veiculo, numero_eixos, tipo_combustivel)
  WHERE categoria_veiculo IS NOT NULL AND numero_eixos IS NOT NULL;

COMMENT ON COLUMN public.veiculos_custos.tipo_veiculo IS 'DEPRECATED como chave: derivado de categoria_veiculo + numero_eixos; o vínculo com a frota usa categoria_veiculo, numero_eixos e tipo_combustivel';