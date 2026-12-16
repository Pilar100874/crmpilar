ALTER TABLE public.orcamentos ADD COLUMN IF NOT EXISTS saldo_do_pedido_id uuid REFERENCES public.orcamentos(id) ON DELETE SET NULL;
ALTER TABLE public.orcamentos ADD COLUMN IF NOT EXISTS faturado_parcial_em timestamptz;
COMMENT ON COLUMN public.orcamentos.saldo_do_pedido_id IS 'Pedido do qual este é o saldo (o que faltou separar quando o original foi faturado parcialmente).';
COMMENT ON COLUMN public.orcamentos.faturado_parcial_em IS 'Quando o pedido foi liberado para faturar só com o que estava separado.';
CREATE INDEX IF NOT EXISTS orcamentos_saldo_do_pedido_idx ON public.orcamentos (saldo_do_pedido_id) WHERE saldo_do_pedido_id IS NOT NULL;

ALTER TABLE public.estoque_separacao_etapas DROP CONSTRAINT IF EXISTS estoque_separacao_etapas_etapa_check;
ALTER TABLE public.estoque_separacao_etapas ADD CONSTRAINT estoque_separacao_etapas_etapa_check
  CHECK (etapa = ANY (ARRAY['pedido_escolhido','vaga_definida','coleta','conclusao','ajuste','leitura','pausa','faturamento_parcial']));

-- The balance order is born already released: the stage trigger lets it through only inside the partial-invoicing function.
DO $patch$
DECLARE d text; n text;
BEGIN
  d := pg_get_functiondef('public.orcamento_controlar_estagio()'::regprocedure);
  IF position('app.saldo_pedido' in d) = 0 THEN
    n := replace(d, 'IF v_privilegiado THEN RETURN NEW; END IF;', 'IF v_privilegiado OR current_setting(''app.saldo_pedido'', true) = ''1'' THEN RETURN NEW; END IF;');
    IF n = d THEN RAISE EXCEPTION 'orcamento_controlar_estagio mudou: ajuste o trecho do pedido de saldo'; END IF;
    EXECUTE n;
  END IF;
END $patch$;

CREATE OR REPLACE FUNCTION public.estoque_separacao_guardar_historico()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_usuario uuid;
  v_quem uuid[];
  v_coletas jsonb;
BEGIN
  BEGIN
    v_usuario := public.get_current_usuario_id_safe();
  EXCEPTION WHEN OTHERS THEN
    v_usuario := NULL;
  END;
  SELECT COALESCE(array_agg(DISTINCT c.coletado_por) FILTER (WHERE c.coletado_por IS NOT NULL), '{}'),
         COALESCE(jsonb_agg(jsonb_build_object('produto_id', c.produto_id, 'quantidade', c.quantidade, 'origem_id', c.origem_id, 'coletado_por', c.coletado_por, 'coletado_em', c.created_at) ORDER BY c.created_at), '[]'::jsonb)
    INTO v_quem, v_coletas
  FROM public.estoque_separacao_coletas c WHERE c.separacao_id = OLD.id;
  IF cardinality(v_quem) = 0 AND OLD.criado_por IS NOT NULL THEN
    v_quem := ARRAY[OLD.criado_por];
  END IF;
  INSERT INTO public.estoque_separacoes_historico
    (estabelecimento_id, orcamento_id, vaga_id, situacao, separado_por, iniciada_por, iniciada_em, concluida_em, coletas, desfeita_por)
  VALUES (OLD.estabelecimento_id, OLD.orcamento_id, OLD.vaga_id, OLD.status, v_quem, OLD.criado_por, OLD.created_at, OLD.concluida_em, v_coletas, v_usuario);
  -- An order invoiced partially keeps its picked quantities: what was missing already lives in its balance order.
  IF EXISTS (SELECT 1 FROM public.orcamentos o WHERE o.id = OLD.orcamento_id AND o.etapa IN ('pedido', 'a_faturar') AND o.faturado_parcial_em IS NULL)
     AND EXISTS (SELECT 1 FROM public.orcamento_itens i WHERE i.orcamento_id = OLD.orcamento_id AND i.quantidade_original IS NOT NULL) THEN
    PERFORM public.estoque_separacao_aplicar_quantidade(OLD.orcamento_id, NULL, NULL);
  END IF;
  RETURN OLD;
END;
$function$;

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

CREATE OR REPLACE FUNCTION public.pedido_excluir_saldo(p_orcamento uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_est uuid; v_usuario uuid; v_ped public.orcamentos%ROWTYPE;
BEGIN
  v_est := public.get_auth_user_estabelecimento_id();
  v_usuario := public.get_current_usuario_id_safe();
  IF v_est IS NULL OR v_usuario IS NULL OR NOT public.is_usuario_interno(auth.uid()) THEN
    RAISE EXCEPTION 'Usuário interno não identificado';
  END IF;
  SELECT * INTO v_ped FROM public.orcamentos WHERE id = p_orcamento AND estabelecimento_id = v_est AND saldo_do_pedido_id IS NOT NULL FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Só um pedido de saldo pode ser excluído por aqui'; END IF;
  IF v_ped.etapa IN ('a_faturar', 'finalizado') THEN RAISE EXCEPTION 'Este saldo já foi liberado para faturar'; END IF;
  IF EXISTS (SELECT 1 FROM public.estoque_separacoes WHERE orcamento_id = p_orcamento) THEN
    RAISE EXCEPTION 'Este saldo já começou a ser separado. Esvazie a vaga de separação antes de excluir.';
  END IF;
  IF EXISTS (SELECT 1 FROM public.notas_fiscais WHERE orcamento_id = p_orcamento AND status <> 'cancelada') THEN
    RAISE EXCEPTION 'Este saldo já tem nota fiscal preparada';
  END IF;
  INSERT INTO public.orcamento_historico (orcamento_id, usuario_id, tipo_usuario, acao, dados_anteriores)
  SELECT v_ped.saldo_do_pedido_id, v_usuario, 'sistema', 'saldo_excluido',
    jsonb_build_object('saldo_id', p_orcamento, 'valor_total', v_ped.valor_total,
      'itens', (SELECT COALESCE(jsonb_agg(jsonb_build_object('produto_id', i.produto_id, 'quantidade', i.quantidade, 'preco_unitario', i.preco_unitario)), '[]'::jsonb) FROM public.orcamento_itens i WHERE i.orcamento_id = p_orcamento));
  DELETE FROM public.orcamentos WHERE id = p_orcamento;
  RETURN true;
END $function$;

REVOKE ALL ON FUNCTION public.estoque_faturar_separado(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.pedido_excluir_saldo(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.estoque_faturar_separado(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.pedido_excluir_saldo(uuid) TO authenticated, service_role;