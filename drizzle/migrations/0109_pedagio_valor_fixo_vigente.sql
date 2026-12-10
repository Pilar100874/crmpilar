CREATE OR REPLACE FUNCTION public.pedagio_valor_fixo_vigente(p_estabelecimento_id uuid)
RETURNS numeric
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT CASE
    WHEN NOT public.user_in_estabelecimento(p_estabelecimento_id) THEN NULL
    WHEN EXISTS (
      SELECT 1 FROM public.pedagio_api_config c
      WHERE c.estabelecimento_id = p_estabelecimento_id AND c.ativo IS TRUE AND c.provider <> 'valor_fixo'
    ) THEN NULL
    ELSE (
      SELECT CASE
        WHEN c.configuracoes->>'usar' = 'true' AND c.configuracoes->>'valor' ~ '^[0-9]+(\.[0-9]+)?$'
        THEN (c.configuracoes->>'valor')::numeric
      END
      FROM public.pedagio_api_config c
      WHERE c.estabelecimento_id = p_estabelecimento_id AND c.provider = 'valor_fixo'
    )
  END;
$$;

REVOKE ALL ON FUNCTION public.pedagio_valor_fixo_vigente(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.pedagio_valor_fixo_vigente(uuid) TO authenticated;