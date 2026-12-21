ALTER TABLE public.producao_ordens ADD COLUMN sequencia_aprovada boolean NOT NULL DEFAULT false;
CREATE OR REPLACE FUNCTION public.producao_aplicar_plano(p_itens jsonb, p_tipo text, p_resumo text, p_automatico boolean DEFAULT false)
RETURNS integer LANGUAGE plpgsql SET search_path = public AS $$
DECLARE i jsonb; n integer := 0; afetadas integer;
BEGIN
  IF jsonb_typeof(p_itens) <> 'array' THEN RAISE EXCEPTION 'Plano inválido'; END IF;
  FOR i IN SELECT * FROM jsonb_array_elements(p_itens) LOOP
    UPDATE producao_ordens SET
      sequencia = coalesce((i->>'sequencia')::integer, sequencia),
      sequencia_aprovada = true,
      maquina_id = CASE WHEN i ? 'maquina_id' THEN nullif(i->>'maquina_id','')::uuid ELSE maquina_id END,
      agrupamento_id = CASE WHEN i ? 'agrupamento_id' THEN nullif(i->>'agrupamento_id','')::uuid ELSE agrupamento_id END,
      data_prevista = coalesce(nullif(i->>'data_prevista','')::date, data_prevista)
    WHERE id = (i->>'id')::uuid AND status IN ('aberta','em_producao');
    GET DIAGNOSTICS afetadas = ROW_COUNT;
    n := n + afetadas;
  END LOOP;
  INSERT INTO producao_decisoes (tipo, resumo, detalhes, automatico) VALUES (p_tipo, p_resumo, p_itens, coalesce(p_automatico, false));
  RETURN n;
END $$;
REVOKE EXECUTE ON FUNCTION public.producao_aplicar_plano(jsonb, text, text, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.producao_aplicar_plano(jsonb, text, text, boolean) TO authenticated, service_role;