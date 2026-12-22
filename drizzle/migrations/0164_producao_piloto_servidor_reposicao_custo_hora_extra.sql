ALTER TABLE public.producao_config
  ADD COLUMN IF NOT EXISTS custo_hora_operador numeric NOT NULL DEFAULT 0 CHECK (custo_hora_operador >= 0),
  ADD COLUMN IF NOT EXISTS adicional_hora_extra_pct numeric NOT NULL DEFAULT 50 CHECK (adicional_hora_extra_pct >= 0),
  ADD COLUMN IF NOT EXISTS adicional_folga_pct numeric NOT NULL DEFAULT 100 CHECK (adicional_folga_pct >= 0),
  ADD COLUMN IF NOT EXISTS piloto_ultima_execucao timestamptz;

ALTER TABLE public.producao_horas_extras
  ADD COLUMN IF NOT EXISTS pessoas integer CHECK (pessoas IS NULL OR pessoas >= 0),
  ADD COLUMN IF NOT EXISTS custo_estimado numeric CHECK (custo_estimado IS NULL OR custo_estimado >= 0);

-- Finished products already promised to released customer orders that were not invoiced yet.
CREATE OR REPLACE FUNCTION public.producao_pedidos_comprometidos()
RETURNS TABLE(produto_id uuid, unidade_id uuid, quantidade numeric, pedidos integer)
LANGUAGE sql STABLE SET search_path TO 'public' AS $$
  SELECT i.produto_id, o.unidade_id, sum(i.quantidade), count(DISTINCT o.id)::int
    FROM orcamentos o
    JOIN orcamento_itens i ON i.orcamento_id = o.id
    JOIN produtos p ON p.id = i.produto_id AND p.produzido
   WHERE o.estabelecimento_id = get_auth_user_estabelecimento_id()
     AND o.etapa IN ('pedido', 'a_faturar')
     AND NOT EXISTS (SELECT 1 FROM notas_fiscais n WHERE n.orcamento_id = o.id AND n.situacao = 'autorizada')
   GROUP BY i.produto_id, o.unidade_id;
$$;
REVOKE ALL ON FUNCTION public.producao_pedidos_comprometidos() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.producao_pedidos_comprometidos() TO authenticated, service_role;

-- Autopilot running on the server: same writes as producao_aplicar_plano, for one company, never releasing a locked position.
CREATE OR REPLACE FUNCTION public.producao_aplicar_plano_servico(p_estabelecimento uuid, p_itens jsonb, p_tipo text, p_resumo text)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE i jsonb; n integer := 0; afetadas integer; antes jsonb; conflito record;
BEGIN
  IF p_estabelecimento IS NULL OR jsonb_typeof(p_itens) <> 'array' THEN RAISE EXCEPTION 'Plano inválido'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('producao_plano:' || p_estabelecimento::text, 0));
  SELECT coalesce(jsonb_object_agg(o.id::text, jsonb_build_object('s', o.sequencia, 'a', o.sequencia_aprovada)), '{}'::jsonb) INTO antes
    FROM producao_ordens o WHERE o.estabelecimento_id = p_estabelecimento AND o.status IN ('aberta','em_producao');
  FOR i IN SELECT * FROM jsonb_array_elements(p_itens) LOOP
    UPDATE producao_ordens SET
      sequencia = coalesce((i->>'sequencia')::integer, sequencia),
      sequencia_aprovada = true,
      maquina_id = CASE WHEN i ? 'maquina_id' THEN nullif(i->>'maquina_id','')::uuid ELSE maquina_id END,
      data_prevista = coalesce(nullif(i->>'data_prevista','')::date, data_prevista)
    WHERE id = (i->>'id')::uuid AND estabelecimento_id = p_estabelecimento AND status IN ('aberta','em_producao');
    GET DIAGNOSTICS afetadas = ROW_COUNT;
    n := n + afetadas;
  END LOOP;
  SELECT l.numero AS travada, x.numero AS outra INTO conflito
    FROM producao_ordens l
    JOIN orcamentos p ON p.id = l.orcamento_id AND p.data_entrega_cliente IS NOT NULL
    JOIN producao_ordens x ON x.estabelecimento_id = l.estabelecimento_id AND x.id <> l.id
      AND x.status IN ('aberta','em_producao') AND x.sequencia < l.sequencia
   WHERE l.estabelecimento_id = p_estabelecimento AND l.status IN ('aberta','em_producao')
     AND coalesce((antes->(l.id::text)->>'a')::boolean, false)
     AND x.id IN (SELECT (e->>'id')::uuid FROM jsonb_array_elements(p_itens) e)
     AND (NOT coalesce((antes->(x.id::text)->>'a')::boolean, false)
          OR (antes->(x.id::text)->>'s')::integer > (antes->(l.id::text)->>'s')::integer)
   LIMIT 1;
  IF FOUND THEN
    RAISE EXCEPTION 'A OP nº % tem entrega programada com o cliente e não pode perder a posição para a OP nº %', conflito.travada, conflito.outra;
  END IF;
  INSERT INTO producao_decisoes (estabelecimento_id, tipo, resumo, detalhes, automatico, registrado_por)
  VALUES (p_estabelecimento, p_tipo, p_resumo, p_itens, true, NULL);
  RETURN n;
END $$;
REVOKE ALL ON FUNCTION public.producao_aplicar_plano_servico(uuid, jsonb, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.producao_aplicar_plano_servico(uuid, jsonb, text, text) TO service_role;

CREATE OR REPLACE FUNCTION public.producao_analise_periodo(p_inicio date, p_fim date)
 RETURNS jsonb LANGUAGE plpgsql STABLE SET search_path TO 'public'
AS $function$
DECLARE v jsonb;
BEGIN
  IF p_inicio IS NULL OR p_fim IS NULL OR p_fim < p_inicio OR p_fim - p_inicio > 366 THEN
    RAISE EXCEPTION 'Informe um período válido de até 366 dias' USING ERRCODE = '22023';
  END IF;
  SELECT jsonb_build_object(
    'producao', COALESCE((SELECT jsonb_agg(x) FROM (
      SELECT a.data, a.maquina_id, o.produto_id,
             sum(a.quantidade_boa) AS boa, sum(a.quantidade_perda) AS perda,
             sum(a.meta_quantidade) AS meta,
             sum(a.quantidade_boa) FILTER (WHERE a.meta_quantidade IS NOT NULL) AS boa_com_meta,
             sum(COALESCE(a.minutos_trabalhados,0)) AS minutos
      FROM producao_apontamentos a LEFT JOIN producao_ordens o ON o.id = a.ordem_id
      WHERE a.data BETWEEN p_inicio AND p_fim
      GROUP BY a.data, a.maquina_id, o.produto_id) x), '[]'::jsonb),
    'perdas', COALESCE((SELECT jsonb_agg(x) FROM (
      SELECT a.maquina_id, COALESCE(NULLIF(trim(a.motivo_perda),''),'Sem motivo informado') AS motivo, sum(a.quantidade_perda) AS quantidade
      FROM producao_apontamentos a
      WHERE a.data BETWEEN p_inicio AND p_fim AND a.quantidade_perda > 0
      GROUP BY 1, 2) x), '[]'::jsonb),
    'operadores', COALESCE((SELECT jsonb_agg(x) FROM (
      SELECT op AS operador_id, sum(a.quantidade_boa) AS boa, sum(a.quantidade_perda) AS perda,
             sum(a.meta_quantidade) AS meta,
             sum(a.quantidade_boa) FILTER (WHERE a.meta_quantidade IS NOT NULL) AS boa_com_meta
      FROM producao_apontamentos a, unnest(a.operadores) op
      WHERE a.data BETWEEN p_inicio AND p_fim
      GROUP BY op) x), '[]'::jsonb),
    'paradas', COALESCE((SELECT jsonb_agg(x) FROM (
      SELECT d::date AS data, p.maquina_id, COALESCE(NULLIF(trim(p.motivo),''),'Sem motivo informado') AS motivo,
             round(sum(extract(epoch FROM (least(p.fim_l, d + interval '1 day') - greatest(p.inicio_l, d))) / 60))::int AS minutos
      FROM (SELECT maquina_id, motivo, inicio AT TIME ZONE 'America/Sao_Paulo' AS inicio_l,
                   COALESCE(fim, now()) AT TIME ZONE 'America/Sao_Paulo' AS fim_l
            FROM producao_paradas
            WHERE inicio < ((p_fim + 1)::timestamp AT TIME ZONE 'America/Sao_Paulo')
              AND COALESCE(fim, now()) >= (p_inicio::timestamp AT TIME ZONE 'America/Sao_Paulo')) p,
           generate_series(greatest(p.inicio_l::date, p_inicio)::timestamp, least(p.fim_l::date, p_fim)::timestamp, interval '1 day') d
      WHERE least(p.fim_l, d + interval '1 day') > greatest(p.inicio_l, d)
      GROUP BY 1, 2, 3) x), '[]'::jsonb),
    'faltas', COALESCE((SELECT jsonb_agg(x) FROM (
      SELECT f.data, COALESCE(NULLIF(trim(f.motivo),''),'Sem motivo informado') AS motivo, count(*)::int AS pessoas
      FROM producao_faltas f WHERE f.data BETWEEN p_inicio AND p_fim GROUP BY 1, 2) x), '[]'::jsonb),
    'horas_extras', COALESCE((SELECT jsonb_agg(x) FROM (
      SELECT h.maquina_id, sum(h.minutos)::int AS minutos, sum(COALESCE(h.custo_estimado, 0)) AS custo,
             count(*) FILTER (WHERE h.custo_estimado IS NULL)::int AS sem_custo
      FROM producao_horas_extras h WHERE h.data BETWEEN p_inicio AND p_fim GROUP BY 1) x), '[]'::jsonb)
  ) INTO v;
  RETURN v;
END;
$function$;