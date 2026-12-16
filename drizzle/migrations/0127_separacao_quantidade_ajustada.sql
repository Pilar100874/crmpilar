ALTER TABLE public.orcamento_itens
  ADD COLUMN IF NOT EXISTS quantidade_original numeric,
  ADD COLUMN IF NOT EXISTS quantidade_ajustada_por uuid,
  ADD COLUMN IF NOT EXISTS quantidade_ajustada_em timestamptz;
COMMENT ON COLUMN public.orcamento_itens.quantidade_original IS 'Quantity the customer asked for, kept when picking changed quantidade; null when untouched.';

ALTER TABLE public.estoque_separacao_etapas DROP CONSTRAINT IF EXISTS estoque_separacao_etapas_etapa_check;
ALTER TABLE public.estoque_separacao_etapas ADD CONSTRAINT estoque_separacao_etapas_etapa_check
  CHECK (etapa = ANY (ARRAY['pedido_escolhido','vaga_definida','coleta','conclusao','ajuste']));

-- Products sold by weight or measure may be picked above the ordered quantity; counted ones may not.
CREATE OR REPLACE FUNCTION public.estoque_unidade_por_medida(p_unidade text)
RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path TO 'public' AS $$
  SELECT lower(btrim(coalesce(p_unidade, ''))) = ANY (ARRAY['kg','g','gr','t','ton','tn','m','mt','mts','m2','m²','m3','m³','l','lt','ml','cm','mm','km']);
$$;

-- A quantity change made by picking does not send the order back to approval.
CREATE OR REPLACE FUNCTION public.orcamento_itens_reconferir_pedido()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE v_id uuid;
BEGIN
  IF auth.role() IS NULL OR auth.role() = 'service_role' THEN RETURN NULL; END IF;
  IF current_setting('app.ajuste_separacao', true) = '1' THEN RETURN NULL; END IF;
  v_id := CASE WHEN TG_OP = 'DELETE' THEN OLD.orcamento_id ELSE NEW.orcamento_id END;
  UPDATE public.orcamentos SET etapa = 'aguardando_aprovacao' WHERE id = v_id AND etapa = 'pedido';
  RETURN NULL;
END $function$;

-- Internal: sets the order quantity of a product to p_nova (keeping the original), or restores originals when p_nova is null.
CREATE OR REPLACE FUNCTION public.estoque_separacao_aplicar_quantidade(p_orcamento uuid, p_produto uuid, p_nova numeric)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE
  v_antes numeric; v_depois numeric; v_resta numeric; v_desc numeric; v_r numeric; v_primeira uuid; v_usuario uuid;
  r record;
BEGIN
  SELECT COALESCE(SUM(subtotal), 0) INTO v_antes FROM public.orcamento_itens WHERE orcamento_id = p_orcamento;
  BEGIN v_usuario := public.get_current_usuario_id_safe(); EXCEPTION WHEN OTHERS THEN v_usuario := NULL; END;
  PERFORM set_config('app.ajuste_separacao', '1', true);
  IF p_nova IS NULL THEN
    UPDATE public.orcamento_itens
    SET quantidade = quantidade_original, subtotal = round(quantidade_original * preco_unitario, 2),
        quantidade_original = NULL, quantidade_ajustada_por = NULL, quantidade_ajustada_em = NULL
    WHERE orcamento_id = p_orcamento AND quantidade_original IS NOT NULL AND (p_produto IS NULL OR produto_id = p_produto);
  ELSE
    v_resta := p_nova;
    FOR r IN SELECT id, quantidade FROM public.orcamento_itens WHERE orcamento_id = p_orcamento AND produto_id = p_produto ORDER BY created_at, id LOOP
      IF v_primeira IS NULL THEN v_primeira := r.id; END IF;
      IF r.quantidade > v_resta THEN
        UPDATE public.orcamento_itens
        SET quantidade_original = COALESCE(quantidade_original, quantidade), quantidade = v_resta, subtotal = round(v_resta * preco_unitario, 2),
            quantidade_ajustada_por = v_usuario, quantidade_ajustada_em = now()
        WHERE id = r.id;
        v_resta := 0;
      ELSE
        v_resta := v_resta - r.quantidade;
      END IF;
    END LOOP;
    IF v_resta > 0 AND v_primeira IS NOT NULL THEN
      UPDATE public.orcamento_itens
      SET quantidade_original = COALESCE(quantidade_original, quantidade), quantidade = quantidade + v_resta, subtotal = round((quantidade + v_resta) * preco_unitario, 2),
          quantidade_ajustada_por = v_usuario, quantidade_ajustada_em = now()
      WHERE id = v_primeira;
    END IF;
  END IF;
  SELECT COALESCE(SUM(subtotal), 0) INTO v_depois FROM public.orcamento_itens WHERE orcamento_id = p_orcamento;
  IF v_depois <> v_antes THEN
    -- The order keeps the share of discount it already had.
    SELECT COALESCE(valor_desconto, 0) INTO v_desc FROM public.orcamentos WHERE id = p_orcamento;
    v_r := CASE WHEN v_antes > 0 THEN GREATEST(0, LEAST(1, (v_antes - v_desc) / v_antes)) ELSE 1 END;
    UPDATE public.orcamentos
    SET valor_total = GREATEST(0, round(COALESCE(valor_total, 0) + (v_depois - v_antes) * v_r, 2)),
        valor_desconto = GREATEST(0, round(COALESCE(valor_desconto, 0) + (v_depois - v_antes) * (1 - v_r), 2))
    WHERE id = p_orcamento;
  END IF;
  PERFORM set_config('app.ajuste_separacao', '', true);
END $function$;
REVOKE ALL ON FUNCTION public.estoque_separacao_aplicar_quantidade(uuid, uuid, numeric) FROM PUBLIC, anon, authenticated;

-- Closes one item of an order with what was actually picked: the order quantity becomes the picked one.
CREATE OR REPLACE FUNCTION public.estoque_fechar_item_separacao(p_orcamento uuid, p_produto uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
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
REVOKE ALL ON FUNCTION public.estoque_fechar_item_separacao(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.estoque_fechar_item_separacao(uuid, uuid) TO authenticated;

DROP FUNCTION IF EXISTS public.estoque_confirmar_coleta(uuid, uuid, uuid, numeric, uuid);
CREATE FUNCTION public.estoque_confirmar_coleta(p_orcamento uuid, p_produto uuid, p_origem uuid, p_quantidade numeric, p_vaga uuid DEFAULT NULL::uuid, p_fechar boolean DEFAULT false)
 RETURNS jsonb LANGUAGE plpgsql SET search_path TO 'public'
AS $function$
DECLARE
  v_est uuid;
  v_usuario uuid;
  v_sep public.estoque_separacoes%ROWTYPE;
  v_vaga uuid;
  v_pedido numeric;
  v_coletado numeric;
  v_falta boolean;
  v_outro text;
  v_unidade text;
  v_fecho jsonb;
BEGIN
  v_est := public.get_auth_user_estabelecimento_id();
  v_usuario := public.get_current_usuario_id_safe();
  IF v_est IS NULL OR v_usuario IS NULL OR NOT public.is_usuario_interno(auth.uid()) THEN
    RAISE EXCEPTION 'Usuário interno não identificado';
  END IF;
  IF p_quantidade IS NULL OR p_quantidade <= 0 THEN
    RAISE EXCEPTION 'Informe uma quantidade maior que zero';
  END IF;
  -- One picker at a time per company decides slots, so two orders never get the same one.
  PERFORM pg_advisory_xact_lock(hashtextextended('estoque_separacao:' || v_est::text, 0));

  PERFORM 1 FROM public.orcamentos WHERE id = p_orcamento AND estabelecimento_id = v_est AND etapa IN ('pedido', 'a_faturar');
  IF NOT FOUND THEN RAISE EXCEPTION 'Este pedido não está liberado para separação'; END IF;

  -- An item another operator is picking right now (lock renewed in the last 15 minutes) is his.
  SELECT COALESCE(u.nome, 'outro operador') INTO v_outro
  FROM public.estoque_separacao_travas t LEFT JOIN public.usuarios u ON u.id = t.usuario_id
  WHERE t.orcamento_id = p_orcamento AND t.produto_id = p_produto AND t.usuario_id <> v_usuario AND t.travado_em >= now() - interval '15 minutes';
  IF v_outro IS NOT NULL THEN
    RAISE EXCEPTION 'Este item está sendo separado por %', v_outro;
  END IF;

  SELECT COALESCE(SUM(quantidade), 0) INTO v_pedido FROM public.orcamento_itens WHERE orcamento_id = p_orcamento AND produto_id = p_produto;
  IF v_pedido <= 0 THEN RAISE EXCEPTION 'Este produto não faz parte do pedido'; END IF;
  SELECT * INTO v_sep FROM public.estoque_separacoes WHERE orcamento_id = p_orcamento FOR UPDATE;
  IF v_sep.id IS NOT NULL AND v_sep.status = 'concluida' THEN
    RAISE EXCEPTION 'A separação deste pedido já foi encerrada';
  END IF;
  SELECT COALESCE(SUM(c.quantidade), 0) INTO v_coletado FROM public.estoque_separacao_coletas c WHERE c.separacao_id = v_sep.id AND c.produto_id = p_produto;
  -- Only products sold by weight or measure may go above what the order asks.
  IF v_coletado + p_quantidade > v_pedido THEN
    SELECT unidade INTO v_unidade FROM public.produtos WHERE id = p_produto;
    IF NOT public.estoque_unidade_por_medida(v_unidade) THEN
      RAISE EXCEPTION 'A quantidade passa do que o pedido ainda precisa (%)', v_pedido - v_coletado;
    END IF;
  END IF;

  v_vaga := v_sep.vaga_id;
  IF v_vaga IS NULL THEN
    -- Only fixed floor slots the user marked as picking slots in the sector plan (reserved "separacao" entry).
    SELECT l.id INTO v_vaga
    FROM public.estoque_localizacoes l
    JOIN public.estoque_setores s ON s.id = l.setor_id
    WHERE l.estabelecimento_id = v_est AND NOT l.temporaria AND l.posicao BETWEEN 2001 AND 2200 AND l.id <> p_origem
      AND (s.planta_modulos -> 'separacao' -> 'vagas' ->> l.posicao::text) = '1'
      AND NOT EXISTS (SELECT 1 FROM public.estoque_produto_localizacoes v WHERE v.localizacao_id = l.id)
      AND NOT EXISTS (SELECT 1 FROM public.estoque_separacoes x WHERE x.vaga_id = l.id AND x.status = 'em_separacao')
    ORDER BY (l.id IS NOT DISTINCT FROM p_vaga) DESC, s.nome, l.posicao, l.id
    LIMIT 1;
    IF v_vaga IS NULL THEN
      RAISE EXCEPTION 'Nenhuma vaga de separação disponível. Libere uma vaga ou marque outra vaga fixa como separação no Editar.';
    END IF;
    IF v_sep.id IS NULL THEN
      INSERT INTO public.estoque_separacoes (estabelecimento_id, orcamento_id, vaga_id, criado_por)
      VALUES (v_est, p_orcamento, v_vaga, v_usuario) RETURNING * INTO v_sep;
    ELSE
      UPDATE public.estoque_separacoes SET vaga_id = v_vaga WHERE id = v_sep.id;
    END IF;
  END IF;
  IF p_origem = v_vaga THEN
    RAISE EXCEPTION 'O material já está na vaga de separação do pedido';
  END IF;

  PERFORM public.estoque_mover_produtos(p_origem, v_vaga, p_produto, p_quantidade);
  INSERT INTO public.estoque_separacao_coletas (estabelecimento_id, separacao_id, produto_id, origem_id, quantidade, coletado_por)
  VALUES (v_est, v_sep.id, p_produto, p_origem, p_quantidade, v_usuario);
  DELETE FROM public.estoque_separacao_travas WHERE orcamento_id = p_orcamento AND produto_id = p_produto;
  INSERT INTO public.estoque_separacao_etapas (estabelecimento_id, orcamento_id, etapa, usuario_id, detalhes)
  VALUES (v_est, p_orcamento, 'coleta', v_usuario, jsonb_build_object('produto_id', p_produto, 'quantidade', p_quantidade, 'origem_id', p_origem, 'vaga_id', v_vaga));

  -- Picked more than asked, or the operator closed the item with less: the order follows what was picked.
  IF v_coletado + p_quantidade > v_pedido OR (COALESCE(p_fechar, false) AND v_coletado + p_quantidade < v_pedido) THEN
    v_fecho := public.estoque_fechar_item_separacao(p_orcamento, p_produto);
    RETURN jsonb_build_object('vaga_id', v_vaga, 'concluida', COALESCE((v_fecho ->> 'concluida')::boolean, false), 'ajustado', true, 'de', v_pedido, 'para', v_coletado + p_quantidade);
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
    VALUES (v_est, p_orcamento, 'conclusao', v_usuario, jsonb_build_object('vaga_id', v_vaga));
  END IF;
  RETURN jsonb_build_object('vaga_id', v_vaga, 'concluida', NOT v_falta);
END;
$function$;
REVOKE ALL ON FUNCTION public.estoque_confirmar_coleta(uuid, uuid, uuid, numeric, uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.estoque_confirmar_coleta(uuid, uuid, uuid, numeric, uuid, boolean) TO authenticated;

-- An undone picking gives the order its original quantities back.
CREATE OR REPLACE FUNCTION public.estoque_separacao_guardar_historico()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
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
  IF EXISTS (SELECT 1 FROM public.orcamentos o WHERE o.id = OLD.orcamento_id AND o.etapa IN ('pedido', 'a_faturar'))
     AND EXISTS (SELECT 1 FROM public.orcamento_itens i WHERE i.orcamento_id = OLD.orcamento_id AND i.quantidade_original IS NOT NULL) THEN
    PERFORM public.estoque_separacao_aplicar_quantidade(OLD.orcamento_id, NULL, NULL);
  END IF;
  RETURN OLD;
END;
$function$;