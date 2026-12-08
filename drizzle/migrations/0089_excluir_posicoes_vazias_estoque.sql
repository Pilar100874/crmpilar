CREATE FUNCTION public.estoque_excluir_posicoes(p_setor uuid, p_modulos text[], p_vagas integer[])
RETURNS integer
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_est uuid;
  v_setor public.estoque_setores%ROWTYPE;
  v_modulos text[] := COALESCE(p_modulos, ARRAY[]::text[]);
  v_vagas integer[] := COALESCE(p_vagas, ARRAY[]::integer[]);
  v_planta jsonb;
  v_chave text;
  v_qtd integer := 0;
  v_parcial integer;
BEGIN
  v_est := public.get_auth_user_estabelecimento_id();
  IF v_est IS NULL OR public.get_current_usuario_id_safe() IS NULL OR NOT public.is_usuario_interno(auth.uid()) THEN
    RAISE EXCEPTION 'Usuário interno não identificado';
  END IF;
  SELECT * INTO v_setor FROM public.estoque_setores WHERE id = p_setor AND estabelecimento_id = v_est FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Setor não encontrado'; END IF;
  IF EXISTS (
    SELECT 1 FROM public.estoque_localizacoes l
      JOIN public.estoque_produto_localizacoes p ON p.localizacao_id = l.id
     WHERE l.setor_id = p_setor
       AND CASE WHEN (COALESCE(l.temporaria,false) AND l.posicao >= 1001) OR (NOT COALESCE(l.temporaria,false) AND l.posicao >= 2001)
                THEN l.posicao = ANY(v_vagas)
                ELSE (l.rua || ':' || l.modulo) = ANY(v_modulos) END
  ) THEN
    RAISE EXCEPTION 'Posição com material: mova ou retire os produtos antes de excluir.';
  END IF;
  DELETE FROM public.estoque_longarinas_config c
   WHERE c.setor_id = p_setor AND (c.rua || ':' || c.modulo) = ANY(v_modulos);
  DELETE FROM public.estoque_localizacoes l
   WHERE l.setor_id = p_setor
     AND NOT ((COALESCE(l.temporaria,false) AND l.posicao >= 1001) OR (NOT COALESCE(l.temporaria,false) AND l.posicao >= 2001))
     AND (l.rua || ':' || l.modulo) = ANY(v_modulos);
  GET DIAGNOSTICS v_parcial = ROW_COUNT; v_qtd := v_qtd + v_parcial;
  DELETE FROM public.estoque_localizacoes l
   WHERE l.setor_id = p_setor
     AND ((COALESCE(l.temporaria,false) AND l.posicao >= 1001) OR (NOT COALESCE(l.temporaria,false) AND l.posicao >= 2001))
     AND l.posicao = ANY(v_vagas);
  GET DIAGNOSTICS v_parcial = ROW_COUNT; v_qtd := v_qtd + v_parcial;
  -- Removed racks stay marked in the plan so growing the sector never recreates them; removed floor slots leave the plan.
  v_planta := COALESCE(v_setor.planta_modulos, '{}'::jsonb);
  FOREACH v_chave IN ARRAY v_modulos LOOP
    IF v_chave ~ '^\d+:\d+$' THEN
      v_planta := jsonb_set(v_planta, ARRAY[v_chave], COALESCE(v_planta -> v_chave, '{}'::jsonb) || '{"removido":true}'::jsonb, true);
    END IF;
  END LOOP;
  IF array_length(v_vagas, 1) > 0 THEN
    v_planta := v_planta - (SELECT array_agg('chao:' || v) FROM unnest(v_vagas) v);
  END IF;
  UPDATE public.estoque_setores SET planta_modulos = v_planta WHERE id = p_setor;
  RETURN v_qtd;
END;
$$;
REVOKE ALL ON FUNCTION public.estoque_excluir_posicoes(uuid, text[], integer[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.estoque_excluir_posicoes(uuid, text[], integer[]) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.estoque_expandir_setor(p_setor uuid, p_ruas integer, p_modulos integer, p_niveis integer, p_posicoes integer)
RETURNS integer
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_est uuid;
  v_setor public.estoque_setores%ROWTYPE;
  v_niveis integer;
  v_qtd integer;
BEGIN
  v_est := public.get_auth_user_estabelecimento_id();
  IF v_est IS NULL OR public.get_current_usuario_id_safe() IS NULL OR NOT public.is_usuario_interno(auth.uid()) THEN
    RAISE EXCEPTION 'Usuário interno não identificado';
  END IF;
  IF p_ruas IS NULL OR p_modulos IS NULL OR p_posicoes IS NULL THEN
    RAISE EXCEPTION 'Quantidades inválidas';
  END IF;
  SELECT * INTO v_setor FROM public.estoque_setores WHERE id = p_setor AND estabelecimento_id = v_est FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Setor não encontrado'; END IF;
  v_niveis := COALESCE(p_niveis, v_setor.niveis);
  IF v_setor.tipo_armazenagem = 'chao' THEN v_niveis := 1; END IF;
  IF p_ruas < v_setor.ruas OR p_modulos < v_setor.modulos OR v_niveis < v_setor.niveis OR p_posicoes < v_setor.posicoes THEN
    RAISE EXCEPTION 'As quantidades do setor não podem diminuir';
  END IF;
  IF p_ruas > 20 OR p_modulos > 30 OR v_niveis > 10 OR p_posicoes > 10 THEN
    RAISE EXCEPTION 'Quantidade acima do limite do setor';
  END IF;
  IF p_ruas * p_modulos * v_niveis * p_posicoes > 2000 THEN
    RAISE EXCEPTION 'Crie até 2.000 posições por setor';
  END IF;
  UPDATE public.estoque_setores SET ruas = p_ruas, modulos = p_modulos, niveis = v_niveis, posicoes = p_posicoes WHERE id = p_setor;
  -- Racks the user removed from the plan are holes in the grid and must not come back.
  INSERT INTO public.estoque_localizacoes (estabelecimento_id, setor_id, rua, modulo, nivel, posicao)
  SELECT v_est, p_setor, r, m, n, p
    FROM generate_series(1, p_ruas) r
    CROSS JOIN generate_series(1, p_modulos) m
    CROSS JOIN generate_series(1, v_niveis) n
    CROSS JOIN generate_series(1, p_posicoes) p
   WHERE COALESCE(v_setor.planta_modulos -> (r || ':' || m) ->> 'removido', 'false') <> 'true'
     AND NOT EXISTS (
     SELECT 1 FROM public.estoque_localizacoes l
     WHERE l.setor_id = p_setor AND l.rua = r AND l.modulo = m AND l.nivel = n AND l.posicao = p
   );
  GET DIAGNOSTICS v_qtd = ROW_COUNT;
  RETURN v_qtd;
END;
$$;