CREATE OR REPLACE FUNCTION public.producao_aplicar_plano(p_itens jsonb, p_tipo text, p_resumo text, p_automatico boolean DEFAULT false)
RETURNS integer LANGUAGE plpgsql SET search_path = public AS $$
DECLARE i jsonb; n integer := 0; afetadas integer; antes jsonb; conflito record;
BEGIN
  IF jsonb_typeof(p_itens) <> 'array' THEN RAISE EXCEPTION 'Plano inválido'; END IF;
  SELECT coalesce(jsonb_object_agg(o.id::text, jsonb_build_object('s', o.sequencia, 'a', o.sequencia_aprovada)), '{}'::jsonb) INTO antes
    FROM producao_ordens o WHERE o.status IN ('aberta','em_producao');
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
  -- Orders of a customer order with a scheduled delivery keep their place: nobody may pass ahead of them.
  SELECT l.numero AS travada, x.numero AS outra INTO conflito
    FROM producao_ordens l
    JOIN orcamentos p ON p.id = l.orcamento_id AND p.data_entrega_cliente IS NOT NULL
    JOIN producao_ordens x ON x.estabelecimento_id = l.estabelecimento_id AND x.id <> l.id
      AND x.status IN ('aberta','em_producao') AND x.sequencia < l.sequencia
   WHERE l.status IN ('aberta','em_producao')
     AND coalesce((antes->(l.id::text)->>'a')::boolean, false)
     AND x.id IN (SELECT (e->>'id')::uuid FROM jsonb_array_elements(p_itens) e)
     AND (NOT coalesce((antes->(x.id::text)->>'a')::boolean, false)
          OR (antes->(x.id::text)->>'s')::integer > (antes->(l.id::text)->>'s')::integer)
   LIMIT 1;
  IF FOUND THEN
    RAISE EXCEPTION 'A OP nº % tem entrega programada com o cliente e não pode perder a posição para a OP nº %', conflito.travada, conflito.outra;
  END IF;
  INSERT INTO producao_decisoes (tipo, resumo, detalhes, automatico) VALUES (p_tipo, p_resumo, p_itens, coalesce(p_automatico, false));
  RETURN n;
END $$;
REVOKE EXECUTE ON FUNCTION public.producao_aplicar_plano(jsonb, text, text, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.producao_aplicar_plano(jsonb, text, text, boolean) TO authenticated, service_role;