ALTER TABLE public.produto_fornecedores
  ADD COLUMN IF NOT EXISTS prazo_reposicao_dias integer;

UPDATE public.produto_fornecedores pf
SET prazo_reposicao_dias = GREATEST(1, COALESCE(p.prazo_reposicao_dias, 15))
FROM public.produtos p
WHERE p.id = pf.produto_id
  AND pf.prazo_reposicao_dias IS NULL;

UPDATE public.produto_fornecedores
SET prazo_reposicao_dias = 15
WHERE prazo_reposicao_dias IS NULL;

ALTER TABLE public.produto_fornecedores
  ALTER COLUMN prazo_reposicao_dias SET DEFAULT 15,
  ALTER COLUMN prazo_reposicao_dias SET NOT NULL;