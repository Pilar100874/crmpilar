ALTER TABLE public.produtos
  ADD COLUMN IF NOT EXISTS permite_girar_qualquer_angulo boolean NOT NULL DEFAULT false;

COMMENT ON COLUMN public.produtos.permite_girar_qualquer_angulo IS
  'false = manter lado para cima (altura sempre na vertical); true = permite armazenar e carregar em qualquer ângulo (pode deitar/girar nos 3 eixos).';