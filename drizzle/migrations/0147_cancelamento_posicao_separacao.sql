CREATE OR REPLACE FUNCTION public.estoque_locais_cancelamento()
RETURNS TABLE(id uuid, deposito text, codigo text)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path=public AS $$
 SELECT l.id,s.nome,
 'CHÃO · F' || CASE WHEN coalesce((s.planta_modulos->'sequencia'->'vagas'->>l.posicao::text)::integer,l.posicao-2000) < 10 THEN '0' ELSE '' END || coalesce((s.planta_modulos->'sequencia'->'vagas'->>l.posicao::text)::integer,l.posicao-2000)::text
 FROM public.estoque_localizacoes l JOIN public.estoque_setores s ON s.id=l.setor_id
 WHERE public.is_usuario_interno(auth.uid())
 AND l.estabelecimento_id=public.get_auth_user_estabelecimento_id()
 AND s.estabelecimento_id=l.estabelecimento_id
 AND s.unidade_id=public.get_minha_unidade_id() AND s.deposito_id IS NOT NULL
 AND NOT l.temporaria AND l.posicao>=2001
 AND s.planta_modulos->'separacao'->'vagas'->>l.posicao::text='1'
 ORDER BY s.nome,l.posicao,l.id;
$$;
REVOKE ALL ON FUNCTION public.estoque_locais_cancelamento() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.estoque_locais_cancelamento() TO authenticated;
DO $$
DECLARE v_def text; v_inicio text; v_novo text;
BEGIN
 SELECT pg_get_functiondef('public.estoque_cancelar_separacao(uuid,text)'::regprocedure) INTO v_def;
 v_inicio := substring(v_def FROM ' v_local :=.*? v_est :=');
 IF v_inicio IS NULL THEN RAISE EXCEPTION 'Não foi encontrado o trecho de validação do local'; END IF;
 v_def := replace(v_def,v_inicio,' v_est :=');
 v_novo := $trecho$
 SELECT deposito || ' — ' || codigo INTO v_local FROM public.estoque_locais_cancelamento() WHERE id::text=p_local_material;
 IF v_local IS NULL THEN RAISE EXCEPTION 'Escolha uma posição de separação de um depósito da unidade atual.'; END IF;
 PERFORM 1 FROM public.estoque_localizacoes l JOIN public.estoque_setores s ON s.id=l.setor_id
 WHERE l.id::text=p_local_material AND l.estabelecimento_id=v_est AND s.unidade_id=public.get_minha_unidade_id()
 AND s.deposito_id IS NOT NULL AND NOT l.temporaria AND l.posicao>=2001
 AND s.planta_modulos->'separacao'->'vagas'->>l.posicao::text='1' FOR SHARE OF l,s;
 IF NOT FOUND THEN RAISE EXCEPTION 'A posição de separação não está mais disponível. Escolha outra posição.'; END IF;
$trecho$;
 IF strpos(v_def,' PERFORM pg_advisory_xact_lock')=0 THEN RAISE EXCEPTION 'Não foi encontrado o ponto de validação'; END IF;
 v_def := replace(v_def,' PERFORM pg_advisory_xact_lock',v_novo || ' PERFORM pg_advisory_xact_lock');
 v_def := replace(v_def,'''local_material'',v_local','''local_material'',v_local,''localizacao_material_id'',p_local_material::uuid');
 EXECUTE v_def;
END $$;