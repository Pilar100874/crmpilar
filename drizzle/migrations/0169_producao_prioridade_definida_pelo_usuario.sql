ALTER TABLE public.producao_ordens ADD COLUMN IF NOT EXISTS prioridade_nivel smallint;
ALTER TABLE public.producao_ordens DROP CONSTRAINT IF EXISTS producao_ordens_prioridade_nivel_check;
ALTER TABLE public.producao_ordens ADD CONSTRAINT producao_ordens_prioridade_nivel_check CHECK (prioridade_nivel IS NULL OR prioridade_nivel IN (1, 2));
COMMENT ON COLUMN public.producao_ordens.prioridade_nivel IS 'User-defined queue level: 2 = priority chosen by the user (ahead of everything), 1 = runs together with customer orders, NULL = natural level (customer order before replenishment).';

CREATE OR REPLACE FUNCTION public.producao_aplicar_plano(p_itens jsonb, p_tipo text, p_resumo text, p_automatico boolean DEFAULT false)
 RETURNS integer
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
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
      prioridade_nivel = CASE WHEN i ? 'prioridade_nivel' AND NOT coalesce(p_automatico, false) THEN nullif(i->>'prioridade_nivel','')::smallint ELSE prioridade_nivel END,
      data_prevista = coalesce(nullif(i->>'data_prevista','')::date, data_prevista)
    WHERE id = (i->>'id')::uuid AND status IN ('aberta','em_producao');
    GET DIAGNOSTICS afetadas = ROW_COUNT;
    n := n + afetadas;
  END LOOP;
  -- Orders of a customer order with a scheduled delivery keep their place, unless the user may release it.
  IF coalesce(p_automatico, false) OR NOT public.producao_pode_liberar_fila() THEN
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
  END IF;
  INSERT INTO producao_decisoes (tipo, resumo, detalhes, automatico) VALUES (p_tipo, p_resumo, p_itens, coalesce(p_automatico, false));
  RETURN n;
END $function$;