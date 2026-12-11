ALTER TABLE public.orcamentos
  ADD COLUMN IF NOT EXISTS transportadora_id uuid REFERENCES public.empresas(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS placa_veiculo text,
  ADD COLUMN IF NOT EXISTS uf_veiculo text,
  ADD COLUMN IF NOT EXISTS especie_volumes text;

ALTER TABLE public.orcamentos
  ADD CONSTRAINT orcamentos_placa_veiculo_formato CHECK (placa_veiculo IS NULL OR placa_veiculo ~ '^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$'),
  ADD CONSTRAINT orcamentos_uf_veiculo_formato CHECK (uf_veiculo IS NULL OR uf_veiculo ~ '^[A-Z]{2}$'),
  ADD CONSTRAINT orcamentos_especie_volumes_tamanho CHECK (especie_volumes IS NULL OR char_length(especie_volumes) <= 60);

CREATE INDEX IF NOT EXISTS orcamentos_transportadora_idx ON public.orcamentos(transportadora_id) WHERE transportadora_id IS NOT NULL;

COMMENT ON COLUMN public.orcamentos.transportadora_id IS 'Transportadora do frete FOB (empresa marcada como transportadora); vai para o grupo de transporte da NF-e.';
COMMENT ON COLUMN public.orcamentos.placa_veiculo IS 'Placa do veículo da transportadora (opcional na NF-e).';
COMMENT ON COLUMN public.orcamentos.uf_veiculo IS 'UF da placa do veículo; obrigatória quando a placa é informada.';
COMMENT ON COLUMN public.orcamentos.especie_volumes IS 'Espécie dos volumes transportados (ex.: Caixa, Volume, Palete) para a NF-e.';