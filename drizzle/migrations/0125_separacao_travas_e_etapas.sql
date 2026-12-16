CREATE TABLE public.estoque_separacao_travas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  estabelecimento_id uuid NOT NULL,
  orcamento_id uuid NOT NULL REFERENCES public.orcamentos(id) ON DELETE CASCADE,
  produto_id uuid NOT NULL REFERENCES public.produtos(id) ON DELETE CASCADE,
  usuario_id uuid NOT NULL,
  travado_em timestamptz NOT NULL DEFAULT now(),
  UNIQUE (orcamento_id, produto_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.estoque_separacao_travas TO authenticated;
GRANT ALL ON public.estoque_separacao_travas TO service_role;
ALTER TABLE public.estoque_separacao_travas ENABLE ROW LEVEL SECURITY;
CREATE POLICY estoque_separacao_travas_internos ON public.estoque_separacao_travas FOR ALL TO authenticated
  USING ((select public.is_usuario_interno((select auth.uid()))) AND estabelecimento_id = (select public.get_auth_user_estabelecimento_id()))
  WITH CHECK ((select public.is_usuario_interno((select auth.uid()))) AND estabelecimento_id = (select public.get_auth_user_estabelecimento_id()));
CREATE INDEX estoque_separacao_travas_estab_idx ON public.estoque_separacao_travas (estabelecimento_id, usuario_id);
CREATE INDEX estoque_separacao_travas_produto_idx ON public.estoque_separacao_travas (produto_id);

CREATE TABLE public.estoque_separacao_etapas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  estabelecimento_id uuid NOT NULL,
  orcamento_id uuid NOT NULL,
  etapa text NOT NULL CHECK (etapa IN ('pedido_escolhido','vaga_definida','coleta','conclusao')),
  usuario_id uuid NOT NULL,
  detalhes jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.estoque_separacao_etapas TO authenticated;
GRANT ALL ON public.estoque_separacao_etapas TO service_role;
ALTER TABLE public.estoque_separacao_etapas ENABLE ROW LEVEL SECURITY;
CREATE POLICY estoque_separacao_etapas_ler ON public.estoque_separacao_etapas FOR SELECT TO authenticated
  USING ((select public.is_usuario_interno((select auth.uid()))) AND estabelecimento_id = (select public.get_auth_user_estabelecimento_id()));
CREATE POLICY estoque_separacao_etapas_incluir ON public.estoque_separacao_etapas FOR INSERT TO authenticated
  WITH CHECK ((select public.is_usuario_interno((select auth.uid()))) AND estabelecimento_id = (select public.get_auth_user_estabelecimento_id())
    AND usuario_id = (select public.get_current_usuario_id_safe()));
CREATE INDEX estoque_separacao_etapas_pedido_idx ON public.estoque_separacao_etapas (orcamento_id, created_at);
CREATE INDEX estoque_separacao_etapas_estab_idx ON public.estoque_separacao_etapas (estabelecimento_id, created_at DESC);

-- Replaces the caller's item locks by the given list (the items of the stop he is at). Empty list releases everything.
CREATE OR REPLACE FUNCTION public.estoque_travar_itens(p_itens jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SET search_path TO 'public'
AS $function$
DECLARE
  v_est uuid;
  v_usuario uuid;
  v_item jsonb;
  v_resultado jsonb;
BEGIN
  v_est := public.get_auth_user_estabelecimento_id();
  v_usuario := public.get_current_usuario_id_safe();
  IF v_est IS NULL OR v_usuario IS NULL OR NOT public.is_usuario_interno(auth.uid()) THEN
    RAISE EXCEPTION 'Usuário interno não identificado';
  END IF;
  IF p_itens IS NULL OR jsonb_typeof(p_itens) <> 'array' OR jsonb_array_length(p_itens) > 200 THEN
    RAISE EXCEPTION 'Lista de itens inválida';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('estoque_separacao:' || v_est::text, 0));

  -- A lock nobody renewed for 15 minutes is a forgotten one.
  DELETE FROM public.estoque_separacao_travas WHERE estabelecimento_id = v_est AND travado_em < now() - interval '15 minutes';
  DELETE FROM public.estoque_separacao_travas t
  WHERE t.estabelecimento_id = v_est AND t.usuario_id = v_usuario
    AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements(p_itens) i
      WHERE (i ->> 'orcamento_id')::uuid = t.orcamento_id AND (i ->> 'produto_id')::uuid = t.produto_id);

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_itens) LOOP
    PERFORM 1 FROM public.orcamentos WHERE id = (v_item ->> 'orcamento_id')::uuid AND estabelecimento_id = v_est;
    IF NOT FOUND THEN RAISE EXCEPTION 'Pedido não encontrado'; END IF;
    INSERT INTO public.estoque_separacao_travas (estabelecimento_id, orcamento_id, produto_id, usuario_id)
    VALUES (v_est, (v_item ->> 'orcamento_id')::uuid, (v_item ->> 'produto_id')::uuid, v_usuario)
    ON CONFLICT (orcamento_id, produto_id) DO UPDATE SET travado_em = now()
      WHERE public.estoque_separacao_travas.usuario_id = v_usuario;
  END LOOP;

  SELECT COALESCE(jsonb_agg(jsonb_build_object('orcamento_id', t.orcamento_id, 'produto_id', t.produto_id, 'usuario_id', t.usuario_id,
      'nome', COALESCE(u.nome, 'outro operador'), 'meu', t.usuario_id = v_usuario)), '[]'::jsonb)
    INTO v_resultado
  FROM public.estoque_separacao_travas t
  LEFT JOIN public.usuarios u ON u.id = t.usuario_id
  WHERE t.estabelecimento_id = v_est;
  RETURN v_resultado;
END;
$function$;
REVOKE EXECUTE ON FUNCTION public.estoque_travar_itens(jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.estoque_travar_itens(jsonb) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.estoque_confirmar_coleta(p_orcamento uuid, p_produto uuid, p_origem uuid, p_quantidade numeric, p_vaga uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public'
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
  SELECT * INTO v_sep FROM public.estoque_separacoes WHERE orcamento_id = p_orcamento FOR UPDATE;
  IF v_sep.id IS NOT NULL AND v_sep.status = 'concluida' THEN
    RAISE EXCEPTION 'A separação deste pedido já foi encerrada';
  END IF;
  SELECT COALESCE(SUM(c.quantidade), 0) INTO v_coletado FROM public.estoque_separacao_coletas c WHERE c.separacao_id = v_sep.id AND c.produto_id = p_produto;
  IF v_coletado + p_quantidade > v_pedido THEN
    RAISE EXCEPTION 'A quantidade passa do que o pedido ainda precisa (%)', v_pedido - v_coletado;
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