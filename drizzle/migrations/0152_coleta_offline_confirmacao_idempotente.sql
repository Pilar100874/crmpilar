CREATE TABLE public.estoque_coletas_offline (id uuid PRIMARY KEY, usuario_id uuid NOT NULL REFERENCES public.usuarios(id), estabelecimento_id uuid NOT NULL REFERENCES public.estabelecimentos(id), payload jsonb NOT NULL, resultado jsonb NOT NULL, confirmado_em timestamptz NOT NULL DEFAULT now());
CREATE INDEX estoque_coletas_offline_usuario_idx ON public.estoque_coletas_offline(usuario_id);
CREATE INDEX estoque_coletas_offline_estabelecimento_idx ON public.estoque_coletas_offline(estabelecimento_id);
GRANT SELECT ON public.estoque_coletas_offline TO authenticated;
GRANT ALL ON public.estoque_coletas_offline TO service_role;
ALTER TABLE public.estoque_coletas_offline ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Operador le seus comprovantes offline" ON public.estoque_coletas_offline FOR SELECT TO authenticated USING (usuario_id = public.get_current_usuario_id_safe() AND estabelecimento_id = public.get_auth_user_estabelecimento_id());
CREATE OR REPLACE FUNCTION public.estoque_sincronizar_coleta(p_id uuid, p_usuario uuid, p_estabelecimento uuid, p_orcamento uuid, p_produto uuid, p_origem uuid, p_vaga uuid, p_quantidade numeric, p_pedida numeric, p_coletada numeric, p_codigo text DEFAULT NULL) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_usuario uuid; v_est uuid; v_payload jsonb; v_reg public.estoque_coletas_offline%ROWTYPE; v_pedida numeric; v_coletada numeric; v_resultado jsonb;
BEGIN
 v_usuario := public.get_current_usuario_id_safe(); v_est := public.get_auth_user_estabelecimento_id();
 IF auth.uid() IS NULL OR NOT public.is_usuario_interno(auth.uid()) OR v_usuario IS NULL OR v_est IS NULL OR p_usuario IS DISTINCT FROM v_usuario OR p_estabelecimento IS DISTINCT FROM v_est THEN RAISE EXCEPTION 'Entre com o mesmo operador e unidade usados na coleta offline'; END IF;
 IF p_id IS NULL OR p_orcamento IS NULL OR p_produto IS NULL OR p_origem IS NULL OR p_vaga IS NULL OR p_quantidade IS NULL OR p_quantidade <= 0 OR p_pedida IS NULL OR p_pedida <= 0 OR p_coletada IS NULL OR p_coletada < 0 OR length(coalesce(p_codigo,'')) > 500 THEN RAISE EXCEPTION 'Dados da coleta pendente invalidos'; END IF;
 v_payload := jsonb_build_object('pedido',p_orcamento,'produto',p_produto,'origem',p_origem,'vaga',p_vaga,'quantidade',p_quantidade,'pedida',p_pedida,'coletada',p_coletada,'codigo',p_codigo);
 PERFORM pg_advisory_xact_lock(hashtextextended('estoque_separacao:' || v_est::text,0));
 SELECT * INTO v_reg FROM public.estoque_coletas_offline WHERE id=p_id;
 IF FOUND THEN
  IF v_reg.usuario_id IS DISTINCT FROM v_usuario OR v_reg.estabelecimento_id IS DISTINCT FROM v_est OR v_reg.payload IS DISTINCT FROM v_payload THEN RAISE EXCEPTION 'Identificador de coleta ja utilizado'; END IF;
  RETURN v_reg.resultado;
 END IF;
 -- The security-definer wrapper explicitly enforces current-unit access to both locations.
 PERFORM 1 FROM public.estoque_localizacoes l JOIN public.estoque_setores s ON s.id=l.setor_id WHERE l.id=p_origem AND l.estabelecimento_id=v_est AND (s.unidade_id IS NULL OR s.unidade_id=public.get_auth_user_unidade_id());
 IF NOT FOUND THEN RAISE EXCEPTION 'Origem nao pertence a unidade atual'; END IF;
 PERFORM 1 FROM public.estoque_localizacoes l JOIN public.estoque_setores s ON s.id=l.setor_id WHERE l.id=p_vaga AND l.estabelecimento_id=v_est AND (s.unidade_id IS NULL OR s.unidade_id=public.get_auth_user_unidade_id());
 IF NOT FOUND THEN RAISE EXCEPTION 'Vaga nao pertence a unidade atual'; END IF;
 SELECT coalesce(sum(quantidade),0) INTO v_pedida FROM public.orcamento_itens WHERE orcamento_id=p_orcamento AND produto_id=p_produto;
 SELECT coalesce(sum(c.quantidade),0) INTO v_coletada FROM public.estoque_separacao_coletas c JOIN public.estoque_separacoes s ON s.id=c.separacao_id WHERE s.orcamento_id=p_orcamento AND c.produto_id=p_produto;
 IF v_pedida IS DISTINCT FROM p_pedida OR v_coletada IS DISTINCT FROM p_coletada THEN RAISE EXCEPTION 'Pedido ou quantidade separada mudou. Confira o material antes de tentar novamente'; END IF;
 IF EXISTS (SELECT 1 FROM public.estoque_separacao_travas WHERE orcamento_id=p_orcamento AND produto_id=p_produto AND usuario_id<>v_usuario AND travado_em>=now()-interval '15 minutes') THEN RAISE EXCEPTION 'Item reservado por outro operador. Confira antes de sincronizar'; END IF;
 IF nullif(btrim(p_codigo),'') IS NOT NULL THEN PERFORM public.estoque_registrar_leitura(p_orcamento,p_produto,p_codigo); END IF;
 v_resultado := public.estoque_confirmar_coleta(p_orcamento,p_produto,p_origem,p_quantidade,p_vaga,false);
 IF (v_resultado->>'vaga_id')::uuid IS DISTINCT FROM p_vaga THEN RAISE EXCEPTION 'Vaga escolhida nao esta disponivel. Confira onde ficou o material'; END IF;
 INSERT INTO public.estoque_coletas_offline(id,usuario_id,estabelecimento_id,payload,resultado) VALUES(p_id,v_usuario,v_est,v_payload,v_resultado);
 RETURN v_resultado;
END $$;
REVOKE ALL ON FUNCTION public.estoque_sincronizar_coleta(uuid,uuid,uuid,uuid,uuid,uuid,uuid,numeric,numeric,numeric,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.estoque_sincronizar_coleta(uuid,uuid,uuid,uuid,uuid,uuid,uuid,numeric,numeric,numeric,text) TO authenticated;