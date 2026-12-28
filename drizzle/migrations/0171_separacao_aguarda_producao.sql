-- An in-house item whose pending quantity is not yet in the pickable addresses: the order may be picked in part but not finalized.
CREATE OR REPLACE FUNCTION public.estoque_item_aguarda_producao(p_orcamento uuid, p_produto uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT COALESCE((SELECT pr.produzido FROM public.produtos pr WHERE pr.id = p_produto), false)
     AND x.pedido - x.coletado > 0.000001
     AND x.disponivel + 0.000001 < x.pedido - x.coletado
  FROM (SELECT
    COALESCE((SELECT SUM(i.quantidade) FROM public.orcamento_itens i WHERE i.orcamento_id = p_orcamento AND i.produto_id = p_produto), 0) AS pedido,
    COALESCE((SELECT SUM(c.quantidade) FROM public.estoque_separacao_coletas c JOIN public.estoque_separacoes s ON s.id = c.separacao_id
              WHERE s.orcamento_id = p_orcamento AND c.produto_id = p_produto), 0) AS coletado,
    COALESCE((SELECT SUM(e.quantidade) FROM public.estoque_produto_localizacoes e
              JOIN public.estoque_localizacoes l ON l.id = e.localizacao_id
              JOIN public.orcamentos o ON o.id = p_orcamento AND o.estabelecimento_id = e.estabelecimento_id
              WHERE e.produto_id = p_produto AND e.quantidade > 0
                -- Fixed floor slots hold material already picked for an order.
                AND NOT (NOT l.temporaria AND l.posicao BETWEEN 2001 AND 2200)), 0) AS disponivel
  ) x
$function$;
REVOKE ALL ON FUNCTION public.estoque_item_aguarda_producao(uuid, uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.estoque_fechar_item_separacao(p_orcamento uuid, p_produto uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_est uuid; v_usuario uuid; v_sep public.estoque_separacoes%ROWTYPE;
  v_pedido numeric; v_coletado numeric; v_outro text; v_unidade text; v_falta boolean;
BEGIN
  v_est := public.get_auth_user_estabelecimento_id();
  v_usuario := public.get_current_usuario_id_safe();
  IF v_est IS NULL OR v_usuario IS NULL OR NOT public.is_usuario_interno(auth.uid()) THEN
    RAISE EXCEPTION 'Usuário interno não identificado';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('estoque_separacao:' || v_est::text, 0));
  PERFORM 1 FROM public.orcamentos WHERE id = p_orcamento AND estabelecimento_id = v_est AND etapa IN ('pedido', 'a_faturar');
  IF NOT FOUND THEN RAISE EXCEPTION 'Este pedido não está liberado para separação'; END IF;

  SELECT COALESCE(u.nome, 'outro operador') INTO v_outro
  FROM public.estoque_separacao_travas t LEFT JOIN public.usuarios u ON u.id = t.usuario_id
  WHERE t.orcamento_id = p_orcamento AND t.produto_id = p_produto AND t.usuario_id <> v_usuario AND t.travado_em >= now() - interval '15 minutes';
  IF v_outro IS NOT NULL THEN RAISE EXCEPTION 'Este item está sendo separado por %', v_outro; END IF;

  SELECT * INTO v_sep FROM public.estoque_separacoes WHERE orcamento_id = p_orcamento AND estabelecimento_id = v_est FOR UPDATE;
  IF v_sep.id IS NULL THEN RAISE EXCEPTION 'Este pedido ainda não começou a ser separado'; END IF;
  IF v_sep.status = 'concluida' THEN RAISE EXCEPTION 'A separação deste pedido já foi encerrada'; END IF;

  SELECT COALESCE(SUM(quantidade), 0) INTO v_pedido FROM public.orcamento_itens WHERE orcamento_id = p_orcamento AND produto_id = p_produto;
  SELECT COALESCE(SUM(quantidade), 0) INTO v_coletado FROM public.estoque_separacao_coletas WHERE separacao_id = v_sep.id AND produto_id = p_produto;
  IF v_coletado <= 0 THEN RAISE EXCEPTION 'Nada deste item foi separado ainda'; END IF;
  IF v_coletado > v_pedido THEN
    SELECT unidade INTO v_unidade FROM public.produtos WHERE id = p_produto;
    IF NOT public.estoque_unidade_por_medida(v_unidade) THEN
      RAISE EXCEPTION 'Este produto é contado por unidade e não pode passar da quantidade do pedido';
    END IF;
  END IF;
  -- An in-house item still being produced is never closed with less: the order waits for it.
  IF v_coletado < v_pedido AND public.estoque_item_aguarda_producao(p_orcamento, p_produto) THEN
    RAISE EXCEPTION 'Este item ainda está em produção. A separação só pode ser finalizada quando ele estiver disponível para separar.';
  END IF;

  IF v_coletado <> v_pedido THEN
    PERFORM public.estoque_separacao_aplicar_quantidade(p_orcamento, p_produto, v_coletado);
    INSERT INTO public.estoque_separacao_etapas (estabelecimento_id, orcamento_id, etapa, usuario_id, detalhes)
    VALUES (v_est, p_orcamento, 'ajuste', v_usuario, jsonb_build_object('produto_id', p_produto, 'de', v_pedido, 'para', v_coletado));
  END IF;

  v_falta := EXISTS (
    SELECT 1 FROM (
      SELECT produto_id, SUM(quantidade) AS pedido FROM public.orcamento_itens
      WHERE orcamento_id = p_orcamento AND produto_id IS NOT NULL GROUP BY produto_id
    ) i
    WHERE i.pedido > COALESCE((SELECT SUM(c.quantidade) FROM public.estoque_separacao_coletas c WHERE c.separacao_id = v_sep.id AND c.produto_id = i.produto_id), 0)
  );
  IF NOT v_falta THEN
    UPDATE public.estoque_separacoes SET status = 'concluida', concluida_em = now() WHERE id = v_sep.id;
    INSERT INTO public.estoque_separacao_etapas (estabelecimento_id, orcamento_id, etapa, usuario_id, detalhes)
    VALUES (v_est, p_orcamento, 'conclusao', v_usuario, jsonb_build_object('vaga_id', v_sep.vaga_id));
  END IF;
  RETURN jsonb_build_object('concluida', NOT v_falta, 'de', v_pedido, 'para', v_coletado);
END $function$;

CREATE OR REPLACE FUNCTION public.estoque_faturar_separado(p_orcamento uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_est uuid; v_usuario uuid; v_ped public.orcamentos%ROWTYPE; v_sep public.estoque_separacoes%ROWTYPE;
  v_outro text; v_saldo uuid; v_total numeric; v_desc numeric; v_itens integer := 0;
  v_resta numeric; v_fica numeric; r record; p record;
BEGIN
  v_est := public.get_auth_user_estabelecimento_id();
  v_usuario := public.get_current_usuario_id_safe();
  IF v_est IS NULL OR v_usuario IS NULL OR NOT public.is_usuario_interno(auth.uid()) THEN
    RAISE EXCEPTION 'Usuário interno não identificado';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('estoque_separacao:' || v_est::text, 0));

  SELECT * INTO v_ped FROM public.orcamentos WHERE id = p_orcamento AND estabelecimento_id = v_est AND etapa IN ('pedido', 'a_faturar') FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Este pedido não está liberado para separação'; END IF;
  SELECT * INTO v_sep FROM public.estoque_separacoes WHERE orcamento_id = p_orcamento AND estabelecimento_id = v_est FOR UPDATE;
  IF v_sep.id IS NULL OR NOT EXISTS (SELECT 1 FROM public.estoque_separacao_coletas WHERE separacao_id = v_sep.id) THEN
    RAISE EXCEPTION 'Nada deste pedido foi separado ainda';
  END IF;
  IF v_sep.status = 'concluida' THEN RAISE EXCEPTION 'Este pedido já está separado por inteiro'; END IF;
  IF EXISTS (SELECT 1 FROM public.notas_fiscais WHERE orcamento_id = p_orcamento AND tipo = 'saida' AND status <> 'cancelada') THEN
    RAISE EXCEPTION 'Este pedido já tem nota fiscal preparada';
  END IF;
  SELECT COALESCE(u.nome, 'outro operador') INTO v_outro
  FROM public.estoque_separacao_travas t LEFT JOIN public.usuarios u ON u.id = t.usuario_id
  WHERE t.orcamento_id = p_orcamento AND t.usuario_id <> v_usuario AND t.travado_em >= now() - interval '15 minutes' LIMIT 1;
  IF v_outro IS NOT NULL THEN RAISE EXCEPTION 'Este pedido está sendo separado por % agora', v_outro; END IF;
  -- Nothing is finalized while an in-house item of the order is still being produced.
  IF EXISTS (SELECT 1 FROM (SELECT DISTINCT produto_id FROM public.orcamento_itens WHERE orcamento_id = p_orcamento AND produto_id IS NOT NULL) i
             WHERE public.estoque_item_aguarda_producao(p_orcamento, i.produto_id)) THEN
    RAISE EXCEPTION 'Este pedido tem item em produção. A separação só pode ser finalizada quando ele estiver disponível para separar.';
  END IF;

  v_total := COALESCE(v_ped.valor_total, 0); v_desc := COALESCE(v_ped.valor_desconto, 0);

  PERFORM set_config('app.saldo_pedido', '1', true);
  INSERT INTO public.orcamentos (estabelecimento_id, cliente_id, vendedor_id, unidade_id, condicao_pagamento_id, tipo_pagamento_id, ajuste_condicao_percentual,
    etapa, status, valor_total, valor_desconto, percentual_desconto, observacoes, empresa_id, origem, tipo_operacao_id, consumidor_final_venda,
    destinacao_mercadoria, presenca_comprador, tipo_frete, frete_cobrado, ordem_compra_cliente, data_entrega_cliente, pendencias_aprovacao,
    aprovado_por, aprovado_em, transportadora_id, placa_veiculo, uf_veiculo, especie_volumes, saldo_do_pedido_id)
  VALUES (v_ped.estabelecimento_id, v_ped.cliente_id, v_ped.vendedor_id, v_ped.unidade_id, v_ped.condicao_pagamento_id, v_ped.tipo_pagamento_id, v_ped.ajuste_condicao_percentual,
    'pedido', v_ped.status, 0, 0, v_ped.percentual_desconto,
    left('Saldo do pedido ' || upper(left(p_orcamento::text, 8)) || COALESCE(E'\n' || NULLIF(v_ped.observacoes, ''), ''), 4000),
    v_ped.empresa_id, v_ped.origem, v_ped.tipo_operacao_id, v_ped.consumidor_final_venda,
    v_ped.destinacao_mercadoria, v_ped.presenca_comprador, v_ped.tipo_frete, 0, v_ped.ordem_compra_cliente, v_ped.data_entrega_cliente, '[]'::jsonb,
    v_ped.aprovado_por, v_ped.aprovado_em, v_ped.transportadora_id, v_ped.placa_veiculo, v_ped.uf_veiculo, v_ped.especie_volumes, p_orcamento)
  RETURNING id INTO v_saldo;
  PERFORM set_config('app.saldo_pedido', '', true);

  -- What was not picked of each line goes to the balance order, at the same price.
  PERFORM set_config('app.ajuste_separacao', '1', true);
  FOR p IN SELECT i.produto_id, COALESCE((SELECT SUM(c.quantidade) FROM public.estoque_separacao_coletas c WHERE c.separacao_id = v_sep.id AND c.produto_id = i.produto_id), 0) AS coletado
           FROM public.orcamento_itens i WHERE i.orcamento_id = p_orcamento AND i.produto_id IS NOT NULL GROUP BY i.produto_id LOOP
    v_resta := p.coletado;
    FOR r IN SELECT * FROM public.orcamento_itens WHERE orcamento_id = p_orcamento AND produto_id = p.produto_id ORDER BY created_at, id LOOP
      v_fica := LEAST(r.quantidade, v_resta); v_resta := v_resta - v_fica;
      IF r.quantidade - v_fica > 0 THEN
        INSERT INTO public.orcamento_itens (orcamento_id, produto_id, quantidade, preco_unitario, preco_original, desconto, subtotal, sentido_carga)
        VALUES (v_saldo, r.produto_id, r.quantidade - v_fica, r.preco_unitario, r.preco_original, r.desconto, round((r.quantidade - v_fica) * r.preco_unitario, 2), r.sentido_carga);
        v_itens := v_itens + 1;
      END IF;
    END LOOP;
  END LOOP;
  PERFORM set_config('app.ajuste_separacao', '', true);
  IF v_itens = 0 THEN RAISE EXCEPTION 'Este pedido já está separado por inteiro'; END IF;

  -- The order keeps only what was picked; its original quantities stay recorded on each line.
  FOR p IN SELECT i.produto_id, SUM(i.quantidade) AS pedido,
                  COALESCE((SELECT SUM(c.quantidade) FROM public.estoque_separacao_coletas c WHERE c.separacao_id = v_sep.id AND c.produto_id = i.produto_id), 0) AS coletado
           FROM public.orcamento_itens i WHERE i.orcamento_id = p_orcamento AND i.produto_id IS NOT NULL GROUP BY i.produto_id LOOP
    IF p.pedido > p.coletado THEN
      PERFORM public.estoque_separacao_aplicar_quantidade(p_orcamento, p.produto_id, p.coletado);
    END IF;
  END LOOP;

  -- The balance order is worth exactly what left the original one.
  UPDATE public.orcamentos s
  SET valor_total = GREATEST(0, round(v_total - COALESCE(o.valor_total, 0), 2)), valor_desconto = GREATEST(0, round(v_desc - COALESCE(o.valor_desconto, 0), 2))
  FROM public.orcamentos o WHERE s.id = v_saldo AND o.id = p_orcamento;

  UPDATE public.estoque_separacoes SET status = 'concluida', concluida_em = now() WHERE id = v_sep.id;
  UPDATE public.orcamentos SET faturado_parcial_em = now(), etapa = 'a_faturar' WHERE id = p_orcamento;
  DELETE FROM public.estoque_separacao_travas WHERE orcamento_id = p_orcamento;
  INSERT INTO public.estoque_separacao_etapas (estabelecimento_id, orcamento_id, etapa, usuario_id, detalhes)
  VALUES (v_est, p_orcamento, 'faturamento_parcial', v_usuario, jsonb_build_object('saldo_id', v_saldo, 'itens_no_saldo', v_itens, 'vaga_id', v_sep.vaga_id));
  RETURN jsonb_build_object('saldo_id', v_saldo, 'itens_no_saldo', v_itens);
END $function$;
