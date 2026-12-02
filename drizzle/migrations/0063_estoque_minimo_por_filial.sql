ALTER TABLE public.estoque_saldos_unidade
  ADD COLUMN IF NOT EXISTS estoque_minimo numeric(14,4) NOT NULL DEFAULT 0;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'estoque_saldos_unidade_minimo_nao_negativo'
  ) THEN
    ALTER TABLE public.estoque_saldos_unidade
      ADD CONSTRAINT estoque_saldos_unidade_minimo_nao_negativo CHECK (estoque_minimo >= 0);
  END IF;
END $$;