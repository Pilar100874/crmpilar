CREATE TABLE public.combustiveis (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  estabelecimento_id uuid NOT NULL REFERENCES public.estabelecimentos(id) ON DELETE CASCADE,
  codigo text NOT NULL CHECK (codigo ~ '^[a-z0-9_]{1,60}$'),
  nome text NOT NULL CHECK (btrim(nome) <> '' AND length(nome) <= 60),
  preco numeric NOT NULL DEFAULT 0 CHECK (preco >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (estabelecimento_id, codigo)
);
CREATE UNIQUE INDEX combustiveis_nome_unico ON public.combustiveis (estabelecimento_id, lower(btrim(nome)));

GRANT SELECT, INSERT, UPDATE, DELETE ON public.combustiveis TO authenticated;
GRANT ALL ON public.combustiveis TO service_role;

ALTER TABLE public.combustiveis ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Usuarios veem combustiveis do estabelecimento" ON public.combustiveis
  FOR SELECT TO authenticated
  USING (estabelecimento_id IN (SELECT u.estabelecimento_id FROM public.usuarios u WHERE u.auth_user_id = auth.uid())
    OR EXISTS (SELECT 1 FROM public.administradores a WHERE a.id = auth.uid()));
CREATE POLICY "Usuarios criam combustiveis do estabelecimento" ON public.combustiveis
  FOR INSERT TO authenticated
  WITH CHECK (estabelecimento_id IN (SELECT u.estabelecimento_id FROM public.usuarios u WHERE u.auth_user_id = auth.uid())
    OR EXISTS (SELECT 1 FROM public.administradores a WHERE a.id = auth.uid()));
CREATE POLICY "Usuarios alteram combustiveis do estabelecimento" ON public.combustiveis
  FOR UPDATE TO authenticated
  USING (estabelecimento_id IN (SELECT u.estabelecimento_id FROM public.usuarios u WHERE u.auth_user_id = auth.uid())
    OR EXISTS (SELECT 1 FROM public.administradores a WHERE a.id = auth.uid()))
  WITH CHECK (estabelecimento_id IN (SELECT u.estabelecimento_id FROM public.usuarios u WHERE u.auth_user_id = auth.uid())
    OR EXISTS (SELECT 1 FROM public.administradores a WHERE a.id = auth.uid()));
CREATE POLICY "Usuarios excluem combustiveis do estabelecimento" ON public.combustiveis
  FOR DELETE TO authenticated
  USING (estabelecimento_id IN (SELECT u.estabelecimento_id FROM public.usuarios u WHERE u.auth_user_id = auth.uid())
    OR EXISTS (SELECT 1 FROM public.administradores a WHERE a.id = auth.uid()));

-- Dados iniciais: os combustíveis que o sistema já oferecia, com os preços já salvos.
-- Flex, GNV e Híbrido usavam o preço da gasolina.
INSERT INTO public.combustiveis (estabelecimento_id, codigo, nome, preco)
SELECT e.id, c.codigo, c.nome,
  COALESCE(CASE c.base
    WHEN 'diesel' THEN p.preco_diesel
    WHEN 'etanol' THEN p.preco_etanol
    WHEN 'eletrico' THEN p.preco_eletrico
    ELSE p.preco_gasolina END, 0)
FROM public.estabelecimentos e
CROSS JOIN (VALUES
  ('diesel', 'Diesel', 'diesel'),
  ('gasolina', 'Gasolina', 'gasolina'),
  ('etanol', 'Etanol', 'etanol'),
  ('flex', 'Flex', 'gasolina'),
  ('gnv', 'GNV', 'gasolina'),
  ('eletrico', 'Elétrico', 'eletrico'),
  ('hibrido', 'Híbrido', 'gasolina')
) AS c(codigo, nome, base)
LEFT JOIN public.combustiveis_precos p ON p.estabelecimento_id = e.id
ON CONFLICT DO NOTHING;

-- Empresas novas já nascem com a lista padrão (preço zero até ser informado)
CREATE OR REPLACE FUNCTION public.combustiveis_semear_estabelecimento()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.combustiveis (estabelecimento_id, codigo, nome)
  VALUES (NEW.id, 'diesel', 'Diesel'), (NEW.id, 'gasolina', 'Gasolina'), (NEW.id, 'etanol', 'Etanol'),
         (NEW.id, 'flex', 'Flex'), (NEW.id, 'gnv', 'GNV'), (NEW.id, 'eletrico', 'Elétrico'), (NEW.id, 'hibrido', 'Híbrido')
  ON CONFLICT DO NOTHING;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.combustiveis_semear_estabelecimento() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER combustiveis_semear_estabelecimento
AFTER INSERT ON public.estabelecimentos
FOR EACH ROW EXECUTE FUNCTION public.combustiveis_semear_estabelecimento();

-- O veículo passa a aceitar qualquer combustível do cadastro
ALTER TABLE public.cv_vehicles DROP CONSTRAINT IF EXISTS cv_vehicles_tipo_combustivel_check;

COMMENT ON TABLE public.combustiveis_precos IS 'DEPRECATED: substituída por public.combustiveis (um registro por combustível)';