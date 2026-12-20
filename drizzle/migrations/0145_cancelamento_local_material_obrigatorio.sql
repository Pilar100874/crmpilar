CREATE OR REPLACE FUNCTION public.estoque_cancelar_separacao(p_orcamento uuid, p_local_material text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_est uuid; v_usuario uuid; v_sep public.estoque_separacoes%ROWTYPE; v_etapa text; v_parcial timestamptz; v_vagas jsonb; v_local text;
BEGIN
 v_local := btrim(p_local_material);
 IF nullif(v_local,'') IS NULL THEN RAISE EXCEPTION 'Informe onde os produtos foram colocados.'; END IF;
 IF length(v_local) > 500 THEN RAISE EXCEPTION 'Descreva o local em até 500 caracteres.'; END IF;
 v_est := public.get_auth_user_estabelecimento_id();
 v_usuario := public.get_current_usuario_id_safe();
 IF v_est IS NULL OR v_usuario IS NULL OR NOT public.is_usuario_interno(auth.uid()) THEN RAISE EXCEPTION 'Usuário interno não identificado'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('estoque_separacao:' || v_est::text,0));
 SELECT etapa, faturado_parcial_em INTO v_etapa,v_parcial FROM public.orcamentos WHERE id=p_orcamento AND estabelecimento_id=v_est FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Pedido não encontrado'; END IF;
 SELECT * INTO v_sep FROM public.estoque_separacoes WHERE orcamento_id=p_orcamento AND estabelecimento_id=v_est FOR UPDATE;
 IF v_sep.id IS NULL THEN RAISE EXCEPTION 'Este pedido não tem separação para cancelar'; END IF;
 IF v_etapa NOT IN ('pedido','a_faturar') THEN RAISE EXCEPTION 'Só é possível cancelar a separação de pedidos em Pedido ou A faturar'; END IF;
 IF v_parcial IS NOT NULL THEN RAISE EXCEPTION 'Este pedido já foi faturado parcialmente: a separação não pode ser cancelada'; END IF;
 SELECT coalesce(jsonb_agg(v.vaga_id),'[]'::jsonb) INTO v_vagas FROM public.estoque_separacao_vagas v WHERE v.separacao_id=v_sep.id;
 DELETE FROM public.estoque_separacao_travas WHERE orcamento_id=p_orcamento;
 DELETE FROM public.estoque_separacoes WHERE id=v_sep.id;
 INSERT INTO public.estoque_separacao_etapas (estabelecimento_id,orcamento_id,etapa,usuario_id,detalhes)
 VALUES(v_est,p_orcamento,'cancelamento',v_usuario,jsonb_build_object('situacao',v_sep.status,'vagas',v_vagas,'local_material',v_local,'escopo','separacao_embalagens_paletes'));
 RETURN jsonb_build_object('vagas',v_vagas,'situacao',v_sep.status,'local_material',v_local);
END; $$;
REVOKE ALL ON FUNCTION public.estoque_cancelar_separacao(uuid,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.estoque_cancelar_separacao(uuid,text) TO authenticated;
CREATE OR REPLACE FUNCTION public.estoque_cancelar_separacao(p_orcamento uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN RAISE EXCEPTION 'Informe onde os produtos foram colocados. Atualize a tela para cancelar com o local obrigatório.'; END; $$;