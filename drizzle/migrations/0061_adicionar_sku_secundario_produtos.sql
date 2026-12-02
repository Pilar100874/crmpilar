ALTER TABLE public.produtos
  ADD COLUMN IF NOT EXISTS sku_secundario text;

CREATE UNIQUE INDEX IF NOT EXISTS idx_produtos_sku_secundario_estabelecimento
  ON public.produtos (estabelecimento_id, sku_secundario)
  WHERE sku_secundario IS NOT NULL AND btrim(sku_secundario) <> '';