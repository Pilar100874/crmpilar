ALTER TABLE public.estoque_separacao_etapas DROP CONSTRAINT estoque_separacao_etapas_etapa_check;
ALTER TABLE public.estoque_separacao_etapas ADD CONSTRAINT estoque_separacao_etapas_etapa_check
  CHECK (etapa = ANY (ARRAY['pedido_escolhido','vaga_definida','coleta','conclusao','ajuste','leitura','pausa','faturamento_parcial','embalagem','etiqueta','cancelamento']));

-- Cancels the picking of an order without moving stock: what was picked stays in the picking slot as material without an order.
CREATE OR REPLACE FUNCTION public.estoque_cancelar_separacao(p_orcamento uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_est uuid;
  v_usuario uuid;
  v_sep public.estoque_separacoes%ROWTYPE;
  v_etapa text;
  v_parcial timestamptz;
  v_vagas jsonb;
BEGIN
  v_est := public.get_auth_user_estabelecimento_id();
  v_usuario := public.get_current_usuario_id_safe();
  IF v_est IS NULL OR v_usuario IS NULL OR NOT public.is_usuario_interno(auth.uid()) THEN
    RAISE EXCEPTION 'Usuário interno não identificado';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('estoque_separacao:' || v_est::text, 0));
  SELECT etapa, faturado_parcial_em INTO v_etapa, v_parcial FROM public.orcamentos WHERE id = p_orcamento AND estabelecimento_id = v_est;
  IF NOT FOUND THEN RAISE EXCEPTION 'Pedido não encontrado'; END IF;
  SELECT * INTO v_sep FROM public.estoque_separacoes WHERE orcamento_id = p_orcamento AND estabelecimento_id = v_est FOR UPDATE;
  IF v_sep.id IS NULL THEN RAISE EXCEPTION 'Este pedido não tem separação para cancelar'; END IF;
  IF v_etapa NOT IN ('pedido', 'a_faturar') THEN RAISE EXCEPTION 'Só é possível cancelar a separação de pedidos em Pedido ou A faturar'; END IF;
  IF v_parcial IS NOT NULL THEN RAISE EXCEPTION 'Este pedido já foi faturado parcialmente: a separação não pode ser cancelada'; END IF;

  SELECT COALESCE(jsonb_agg(v.vaga_id), '[]'::jsonb) INTO v_vagas FROM public.estoque_separacao_vagas v WHERE v.separacao_id = v_sep.id;
  DELETE FROM public.estoque_separacao_travas WHERE orcamento_id = p_orcamento;
  -- Deleting the picking keeps its history (who picked, who undid), restores the ordered quantities and removes volumes; stock links are untouched.
  DELETE FROM public.estoque_separacoes WHERE id = v_sep.id;
  INSERT INTO public.estoque_separacao_etapas (estabelecimento_id, orcamento_id, etapa, usuario_id, detalhes)
  VALUES (v_est, p_orcamento, 'cancelamento', v_usuario, jsonb_build_object('situacao', v_sep.status, 'vagas', v_vagas));
  RETURN jsonb_build_object('vagas', v_vagas, 'situacao', v_sep.status);
END;
$$;
REVOKE ALL ON FUNCTION public.estoque_cancelar_separacao(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.estoque_cancelar_separacao(uuid) TO authenticated;