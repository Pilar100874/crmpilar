ALTER TABLE public.producao_config
  ADD COLUMN IF NOT EXISTS margem_entrega_dias integer NOT NULL DEFAULT 2
  CHECK (margem_entrega_dias >= 0 AND margem_entrega_dias <= 30);