CREATE FUNCTION public.estoque_criar_vagas_chao(p_setor uuid, p_posicoes integer[])
RETURNS integer
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_est uuid;
  v_qtd integer;
BEGIN
  v_est := public.get_auth_user_estabelecimento_id();
  IF v_est IS NULL OR public.get_current_usuario_id_safe() IS NULL OR NOT public.is_usuario_interno(auth.uid()) THEN
    RAISE EXCEPTION 'Usuário interno não identificado';
  END IF;
  PERFORM 1 FROM public.estoque_setores WHERE id = p_setor AND estabelecimento_id = v_est FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Setor não encontrado'; END IF;
  IF EXISTS (SELECT 1 FROM unnest(COALESCE(p_posicoes, '{}')) p WHERE p IS NULL OR NOT (p BETWEEN 1001 AND 1050 OR p BETWEEN 2001 AND 2200)) THEN
    RAISE EXCEPTION 'Vaga no chão inválida';
  END IF;
  INSERT INTO public.estoque_localizacoes (estabelecimento_id, setor_id, rua, modulo, nivel, posicao, temporaria)
  SELECT DISTINCT v_est, p_setor, 1, 1, 1, p, p < 2000 FROM unnest(COALESCE(p_posicoes, '{}')) p
  WHERE NOT EXISTS (SELECT 1 FROM public.estoque_localizacoes l WHERE l.setor_id = p_setor AND l.rua = 1 AND l.modulo = 1 AND l.nivel = 1 AND l.posicao = p);
  GET DIAGNOSTICS v_qtd = ROW_COUNT;
  RETURN v_qtd;
END;
$$;
REVOKE ALL ON FUNCTION public.estoque_criar_vagas_chao(uuid, integer[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.estoque_criar_vagas_chao(uuid, integer[]) TO authenticated, service_role;