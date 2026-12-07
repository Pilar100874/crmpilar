CREATE FUNCTION public.estoque_expandir_setor(p_setor uuid, p_ruas integer, p_modulos integer, p_niveis integer, p_posicoes integer)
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
  INSERT INTO public.estoque_localizacoes (estabelecimento_id, setor_id, rua, modulo, nivel, posicao)
  SELECT v_est, p_setor, r, m, n, p
    FROM generate_series(1, p_ruas) r
    CROSS JOIN generate_series(1, p_modulos) m
    CROSS JOIN generate_series(1, v_niveis) n
    CROSS JOIN generate_series(1, p_posicoes) p
   WHERE NOT EXISTS (
     SELECT 1 FROM public.estoque_localizacoes l
     WHERE l.setor_id = p_setor AND l.rua = r AND l.modulo = m AND l.nivel = n AND l.posicao = p
   );
  GET DIAGNOSTICS v_qtd = ROW_COUNT;
  RETURN v_qtd;
END;
$$;
REVOKE ALL ON FUNCTION public.estoque_expandir_setor(uuid, integer, integer, integer, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.estoque_expandir_setor(uuid, integer, integer, integer, integer) TO authenticated, service_role;