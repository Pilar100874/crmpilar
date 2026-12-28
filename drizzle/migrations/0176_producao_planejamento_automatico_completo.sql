ALTER TABLE public.producao_config
  ADD COLUMN IF NOT EXISTS gerar_ordens_pedidos boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS gerar_ordens_reposicao boolean NOT NULL DEFAULT true;
ALTER TABLE public.producao_config ALTER COLUMN piloto_automatico SET DEFAULT true;

ALTER TABLE public.producao_dias_aprovados
  ADD COLUMN IF NOT EXISTS automatico boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS assinatura text;

CREATE OR REPLACE FUNCTION public.producao_pedidos_comprometidos_servico(p_estabelecimento uuid)
RETURNS TABLE(produto_id uuid, unidade_id uuid, quantidade numeric, pedidos integer)
LANGUAGE sql STABLE SET search_path TO 'public' AS $$
  SELECT i.produto_id, o.unidade_id, sum(i.quantidade), count(DISTINCT o.id)::int
    FROM orcamentos o
    JOIN orcamento_itens i ON i.orcamento_id = o.id
    JOIN produtos p ON p.id = i.produto_id AND p.produzido
   WHERE o.estabelecimento_id = p_estabelecimento
     AND o.etapa IN ('pedido', 'a_faturar')
     AND NOT EXISTS (SELECT 1 FROM notas_fiscais n WHERE n.orcamento_id = o.id AND n.situacao = 'autorizada')
   GROUP BY i.produto_id, o.unidade_id;
$$;
REVOKE ALL ON FUNCTION public.producao_pedidos_comprometidos_servico(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.producao_pedidos_comprometidos_servico(uuid) TO service_role;

-- Creates the production orders the planner asked for. Each item carries the open quantity of its product the
-- planner saw ("visto"): when more is open now, another run already created it and the item is skipped.
CREATE OR REPLACE FUNCTION public.producao_gerar_ordens_servico(p_estabelecimento uuid, p_itens jsonb)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE i jsonb; n integer := 0; prod uuid; ped uuid; un uuid; q numeric; visto numeric; atual numeric; dt date; somado jsonb := '{}'::jsonb;
BEGIN
  IF p_estabelecimento IS NULL OR jsonb_typeof(p_itens) IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'Itens inválidos'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('producao_plano:' || p_estabelecimento::text, 0));
  FOR i IN SELECT * FROM jsonb_array_elements(p_itens) LOOP
    prod := (i->>'produto_id')::uuid; ped := nullif(i->>'orcamento_id','')::uuid; un := nullif(i->>'reposicao_unidade_id','')::uuid;
    q := (i->>'quantidade')::numeric; visto := coalesce((i->>'visto')::numeric, 0); dt := (i->>'data')::date;
    IF prod IS NULL OR q IS NULL OR q <= 0 OR dt IS NULL OR (ped IS NULL) = (un IS NULL) THEN CONTINUE; END IF;
    IF NOT EXISTS (SELECT 1 FROM produtos p WHERE p.id = prod AND p.estabelecimento_id = p_estabelecimento AND p.produzido) THEN CONTINUE; END IF;
    IF ped IS NOT NULL AND NOT EXISTS (SELECT 1 FROM orcamentos r JOIN orcamento_itens t ON t.orcamento_id = r.id
        WHERE r.id = ped AND r.estabelecimento_id = p_estabelecimento AND r.etapa = 'pedido' AND t.produto_id = prod) THEN CONTINUE; END IF;
    IF un IS NOT NULL AND NOT EXISTS (SELECT 1 FROM estoque_saldos_unidade s WHERE s.produto_id = prod AND s.unidade_id = un
        AND s.estabelecimento_id = p_estabelecimento AND s.estoque_minimo > 0) THEN CONTINUE; END IF;
    SELECT coalesce(sum(greatest(0, o.quantidade - o.quantidade_produzida)), 0) INTO atual FROM producao_ordens o
     WHERE o.estabelecimento_id = p_estabelecimento AND o.produto_id = prod AND o.status IN ('aberta','em_producao');
    IF atual - coalesce((somado->>(prod::text))::numeric, 0) > visto + 0.000001 THEN CONTINUE; END IF;
    INSERT INTO producao_ordens (estabelecimento_id, produto_id, quantidade, data_prevista, data_necessaria, orcamento_id, reposicao_unidade_id, unidade_id, motivo, motivo_detalhe, observacoes)
    VALUES (p_estabelecimento, prod, q, dt, CASE WHEN ped IS NULL THEN dt END, ped, un, nullif(i->>'unidade_id','')::uuid,
            CASE WHEN ped IS NULL THEN 'reposicao_estoque' ELSE 'pedido_cliente' END, left(i->>'detalhe', 500), 'Criada automaticamente pelo planejamento');
    somado := somado || jsonb_build_object(prod::text, coalesce((somado->>(prod::text))::numeric, 0) + q);
    n := n + 1;
  END LOOP;
  IF n > 0 THEN
    INSERT INTO producao_decisoes (estabelecimento_id, tipo, resumo, detalhes, automatico, registrado_por)
    VALUES (p_estabelecimento, 'prioridade', n || ' ordem(ns) de produção criada(s) automaticamente pelo planejamento', p_itens, true, NULL);
  END IF;
  RETURN n;
END $$;
REVOKE ALL ON FUNCTION public.producao_gerar_ordens_servico(uuid, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.producao_gerar_ordens_servico(uuid, jsonb) TO service_role;