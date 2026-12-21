ALTER TABLE public.producao_maquinas ADD COLUMN IF NOT EXISTS setor text;

CREATE OR REPLACE FUNCTION public.producao_cadastrar_maquina_com_usuario(p_dados jsonb, p_usuario uuid, p_conhecimento text, p_observacoes text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE v_id uuid;
BEGIN
  IF p_usuario IS NULL OR p_conhecimento IS NULL OR p_conhecimento NOT IN ('iniciante','basico','intermediario','avancado','instrutor') THEN
    RAISE EXCEPTION 'Selecione o usuário e seu grau de conhecimento' USING ERRCODE = '23514';
  END IF;
  IF NULLIF(trim(p_dados->>'nome'),'') IS NULL THEN
    RAISE EXCEPTION 'Informe o nome da máquina' USING ERRCODE = '23514';
  END IF;
  INSERT INTO public.producao_maquinas (nome, estabelecimento_id, unidade_id, fabricante, modelo, observacoes, ativo, em_manutencao, setor)
  VALUES (trim(p_dados->>'nome'), (p_dados->>'estabelecimento_id')::uuid, (p_dados->>'unidade_id')::uuid, p_dados->>'fabricante', p_dados->>'modelo', p_dados->>'observacoes', COALESCE((p_dados->>'ativo')::boolean,true), COALESCE((p_dados->>'em_manutencao')::boolean,false), NULLIF(trim(p_dados->>'setor'),'')) RETURNING id INTO v_id;
  INSERT INTO public.producao_maquina_usuarios (maquina_id, usuario_id, grau_conhecimento, observacoes)
  VALUES (v_id, p_usuario, p_conhecimento, p_observacoes);
  RETURN v_id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.producao_analise_periodo(p_inicio date, p_fim date)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SECURITY INVOKER
 SET search_path TO 'public'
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
      SELECT h.maquina_id, sum(h.minutos)::int AS minutos
      FROM producao_horas_extras h WHERE h.data BETWEEN p_inicio AND p_fim GROUP BY 1) x), '[]'::jsonb)
  ) INTO v;
  RETURN v;
END;
$function$;

REVOKE ALL ON FUNCTION public.producao_analise_periodo(date, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.producao_analise_periodo(date, date) TO authenticated, service_role;