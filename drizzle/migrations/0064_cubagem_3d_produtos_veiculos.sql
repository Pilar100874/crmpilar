ALTER TABLE public.produtos
  ADD COLUMN formato_geometrico text NOT NULL DEFAULT 'retangular',
  ADD COLUMN diametro numeric,
  ADD COLUMN tipo_agrupamento text NOT NULL DEFAULT 'individual',
  ADD COLUMN quantidade_por_agrupamento integer NOT NULL DEFAULT 1;

ALTER TABLE public.produtos
  ADD CONSTRAINT produtos_formato_geometrico_check CHECK (formato_geometrico IN ('retangular', 'cilindrico')),
  ADD CONSTRAINT produtos_diametro_check CHECK (diametro IS NULL OR diametro > 0),
  ADD CONSTRAINT produtos_tipo_agrupamento_check CHECK (tipo_agrupamento IN ('individual', 'caixa', 'palete')),
  ADD CONSTRAINT produtos_quantidade_agrupamento_check CHECK (quantidade_por_agrupamento >= 1);

COMMENT ON COLUMN public.produtos.formato_geometrico IS 'Geometria do item para cubagem: retangular ou cilindrico.';
COMMENT ON COLUMN public.produtos.diametro IS 'Diâmetro do item cilíndrico em centímetros.';
COMMENT ON COLUMN public.produtos.tipo_agrupamento IS 'Unidade considerada na separação: individual, caixa ou palete. Caixa/palete usa as dimensões de embalagem.';
COMMENT ON COLUMN public.produtos.quantidade_por_agrupamento IS 'Quantidade de itens que formam uma caixa ou palete na separação.';

ALTER TABLE public.cv_vehicles
  ADD COLUMN comprimento_interno_cm numeric,
  ADD COLUMN largura_interna_cm numeric,
  ADD COLUMN altura_interna_cm numeric,
  ADD COLUMN capacidade_peso_kg numeric,
  ADD COLUMN tara_kg numeric,
  ADD COLUMN peso_bruto_maximo_kg numeric;

ALTER TABLE public.cv_vehicles
  ADD CONSTRAINT cv_vehicles_comprimento_interno_check CHECK (comprimento_interno_cm IS NULL OR comprimento_interno_cm > 0),
  ADD CONSTRAINT cv_vehicles_largura_interna_check CHECK (largura_interna_cm IS NULL OR largura_interna_cm > 0),
  ADD CONSTRAINT cv_vehicles_altura_interna_check CHECK (altura_interna_cm IS NULL OR altura_interna_cm > 0),
  ADD CONSTRAINT cv_vehicles_capacidade_peso_check CHECK (capacidade_peso_kg IS NULL OR capacidade_peso_kg >= 0),
  ADD CONSTRAINT cv_vehicles_tara_check CHECK (tara_kg IS NULL OR tara_kg >= 0),
  ADD CONSTRAINT cv_vehicles_peso_bruto_check CHECK (peso_bruto_maximo_kg IS NULL OR peso_bruto_maximo_kg >= 0);

COMMENT ON COLUMN public.cv_vehicles.comprimento_interno_cm IS 'Comprimento interno útil do compartimento de carga em centímetros.';
COMMENT ON COLUMN public.cv_vehicles.largura_interna_cm IS 'Largura interna útil do compartimento de carga em centímetros.';
COMMENT ON COLUMN public.cv_vehicles.altura_interna_cm IS 'Altura interna útil do compartimento de carga em centímetros.';
COMMENT ON COLUMN public.cv_vehicles.capacidade_peso_kg IS 'Capacidade máxima de carga útil em quilogramas.';
COMMENT ON COLUMN public.cv_vehicles.tara_kg IS 'Peso do veículo vazio em quilogramas.';
COMMENT ON COLUMN public.cv_vehicles.peso_bruto_maximo_kg IS 'Peso bruto total máximo aplicável em quilogramas.';