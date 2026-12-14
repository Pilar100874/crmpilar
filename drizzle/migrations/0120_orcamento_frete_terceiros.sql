ALTER TABLE public.orcamentos ADD COLUMN IF NOT EXISTS frete_terceiros jsonb;
ALTER TABLE public.orcamentos ADD CONSTRAINT orcamentos_frete_terceiros_objeto CHECK (frete_terceiros IS NULL OR jsonb_typeof(frete_terceiros) = 'object');
COMMENT ON COLUMN public.orcamentos.frete_terceiros IS 'Cotações de frete de terceiros do orçamento e a escolhida: {cotacoes: [...], escolhidaId}';