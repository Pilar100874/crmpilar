CREATE TABLE public.estoque_separacoes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  estabelecimento_id uuid NOT NULL,
  orcamento_id uuid NOT NULL UNIQUE REFERENCES public.orcamentos(id) ON DELETE CASCADE,
  vaga_id uuid REFERENCES public.estoque_localizacoes(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'em_separacao' CHECK (status IN ('em_separacao','concluida')),
  criado_por uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  concluida_em timestamptz
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.estoque_separacoes TO authenticated;
GRANT ALL ON public.estoque_separacoes TO service_role;
ALTER TABLE public.estoque_separacoes ENABLE ROW LEVEL SECURITY;
CREATE POLICY estoque_separacoes_internos ON public.estoque_separacoes FOR ALL TO authenticated
  USING (public.is_usuario_interno(auth.uid()) AND estabelecimento_id = public.get_auth_user_estabelecimento_id())
  WITH CHECK (public.is_usuario_interno(auth.uid()) AND estabelecimento_id = public.get_auth_user_estabelecimento_id());
CREATE UNIQUE INDEX estoque_separacoes_vaga_ativa_idx ON public.estoque_separacoes (vaga_id) WHERE status = 'em_separacao' AND vaga_id IS NOT NULL;
CREATE INDEX estoque_separacoes_vaga_idx ON public.estoque_separacoes (vaga_id);
CREATE INDEX estoque_separacoes_estab_status_idx ON public.estoque_separacoes (estabelecimento_id, status);

CREATE TABLE public.estoque_separacao_coletas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  estabelecimento_id uuid NOT NULL,
  separacao_id uuid NOT NULL REFERENCES public.estoque_separacoes(id) ON DELETE CASCADE,
  produto_id uuid NOT NULL REFERENCES public.produtos(id) ON DELETE CASCADE,
  origem_id uuid REFERENCES public.estoque_localizacoes(id) ON DELETE SET NULL,
  quantidade numeric NOT NULL CHECK (quantidade > 0),
  coletado_por uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.estoque_separacao_coletas TO authenticated;
GRANT ALL ON public.estoque_separacao_coletas TO service_role;
ALTER TABLE public.estoque_separacao_coletas ENABLE ROW LEVEL SECURITY;
CREATE POLICY estoque_separacao_coletas_internos ON public.estoque_separacao_coletas FOR ALL TO authenticated
  USING (public.is_usuario_interno(auth.uid()) AND estabelecimento_id = public.get_auth_user_estabelecimento_id())
  WITH CHECK (public.is_usuario_interno(auth.uid()) AND estabelecimento_id = public.get_auth_user_estabelecimento_id());
CREATE INDEX estoque_separacao_coletas_separacao_idx ON public.estoque_separacao_coletas (separacao_id, produto_id);
CREATE INDEX estoque_separacao_coletas_produto_idx ON public.estoque_separacao_coletas (produto_id);
CREATE INDEX estoque_separacao_coletas_origem_idx ON public.estoque_separacao_coletas (origem_id);

CREATE OR REPLACE FUNCTION public.estoque_confirmar_coleta(p_orcamento uuid, p_produto uuid, p_origem uuid, p_quantidade numeric, p_vaga uuid DEFAULT NULL)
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
    SELECT l.id INTO v_vaga
    FROM public.estoque_localizacoes l
    JOIN public.estoque_setores s ON s.id = l.setor_id
    WHERE l.estabelecimento_id = v_est AND NOT l.temporaria AND l.posicao BETWEEN 2001 AND 2200 AND l.id <> p_origem
      AND NOT EXISTS (SELECT 1 FROM public.estoque_produto_localizacoes v WHERE v.localizacao_id = l.id)
      AND NOT EXISTS (SELECT 1 FROM public.estoque_separacoes x WHERE x.vaga_id = l.id AND x.status = 'em_separacao')
    ORDER BY (l.id IS NOT DISTINCT FROM p_vaga) DESC, s.nome, l.posicao, l.id
    LIMIT 1;
    IF v_vaga IS NULL THEN
      RAISE EXCEPTION 'Nenhuma vaga fixa de separação disponível. Libere uma vaga fixa ou crie outra no Editar.';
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

  v_falta := EXISTS (
    SELECT 1 FROM (
      SELECT produto_id, SUM(quantidade) AS pedido FROM public.orcamento_itens
      WHERE orcamento_id = p_orcamento AND produto_id IS NOT NULL GROUP BY produto_id
    ) i
    WHERE i.pedido > COALESCE((SELECT SUM(c.quantidade) FROM public.estoque_separacao_coletas c WHERE c.separacao_id = v_sep.id AND c.produto_id = i.produto_id), 0)
  );
  IF NOT v_falta THEN
    UPDATE public.estoque_separacoes SET status = 'concluida', concluida_em = now() WHERE id = v_sep.id;
  END IF;
  RETURN jsonb_build_object('vaga_id', v_vaga, 'concluida', NOT v_falta);
END;
$function$;
REVOKE ALL ON FUNCTION public.estoque_confirmar_coleta(uuid, uuid, uuid, numeric, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.estoque_confirmar_coleta(uuid, uuid, uuid, numeric, uuid) TO authenticated;