ALTER TABLE public.produtos
  ADD COLUMN IF NOT EXISTS permite_empilhamento_acima boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS peso_maximo_empilhamento_kg numeric NULL;

COMMENT ON COLUMN public.produtos.permite_empilhamento_acima IS 'Indica se outros materiais podem ser empilhados sobre este produto.';
COMMENT ON COLUMN public.produtos.peso_maximo_empilhamento_kg IS 'Peso maximo suportado em cima (kg) quando permite_empilhamento_acima = true; NULL indica sem limite.';