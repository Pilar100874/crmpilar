ALTER TABLE public.estoque_setores ADD COLUMN IF NOT EXISTS unidade_id uuid REFERENCES public.unidades(id) ON DELETE SET NULL;
COMMENT ON COLUMN public.estoque_setores.unidade_id IS 'Unidade da empresa dona do setor; sem unidade, o setor é visto por todos.';
CREATE INDEX IF NOT EXISTS estoque_setores_unidade_idx ON public.estoque_setores (unidade_id);

UPDATE public.estoque_setores s SET unidade_id = u.unidade_id
FROM public.usuarios u
WHERE u.id = s.criado_por AND s.unidade_id IS NULL AND u.unidade_id IS NOT NULL
  AND EXISTS (SELECT 1 FROM public.unidades n WHERE n.id = u.unidade_id AND n.estabelecimento_id = s.estabelecimento_id);

CREATE OR REPLACE FUNCTION public.estoque_ve_todos_setores()
 RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  SELECT auth.role() IS NULL OR auth.role() = 'service_role'
    OR EXISTS (SELECT 1 FROM public.administradores a WHERE a.id = auth.uid())
    OR public.auth_usuario_tem_papel('admin'::public.app_role)
    OR EXISTS (SELECT 1 FROM public.usuarios u JOIN public.grupos_acesso g ON g.id = u.grupo_acesso_id WHERE u.auth_user_id = auth.uid() AND g.perfil = 'admin');
$function$;

CREATE OR REPLACE FUNCTION public.estoque_setor_visivel(p_unidade uuid)
 RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  SELECT p_unidade IS NULL OR public.estoque_ve_todos_setores() OR p_unidade = public.get_minha_unidade_id();
$function$;

REVOKE ALL ON FUNCTION public.estoque_ve_todos_setores() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.estoque_setor_visivel(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.estoque_ve_todos_setores() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.estoque_setor_visivel(uuid) TO authenticated, service_role;

ALTER POLICY estoque_setores_internos ON public.estoque_setores
  USING (public.is_usuario_interno(auth.uid()) AND estabelecimento_id = public.get_auth_user_estabelecimento_id() AND public.estoque_setor_visivel(unidade_id))
  WITH CHECK (public.is_usuario_interno(auth.uid()) AND estabelecimento_id = public.get_auth_user_estabelecimento_id() AND public.estoque_setor_visivel(unidade_id));

ALTER POLICY estoque_localizacoes_internos ON public.estoque_localizacoes
  USING (public.is_usuario_interno(auth.uid()) AND estabelecimento_id = public.get_auth_user_estabelecimento_id() AND setor_id IN (SELECT s.id FROM public.estoque_setores s))
  WITH CHECK (public.is_usuario_interno(auth.uid()) AND estabelecimento_id = public.get_auth_user_estabelecimento_id() AND setor_id IN (SELECT s.id FROM public.estoque_setores s));

CREATE OR REPLACE FUNCTION public.estoque_setor_definir_unidade()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
BEGIN
  IF auth.role() IS NULL OR auth.role() = 'service_role' THEN RETURN NEW; END IF;
  IF TG_OP = 'INSERT' AND NEW.unidade_id IS NULL THEN NEW.unidade_id := public.get_minha_unidade_id(); END IF;
  IF NEW.unidade_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.unidades n WHERE n.id = NEW.unidade_id AND n.estabelecimento_id = NEW.estabelecimento_id) THEN
    RAISE EXCEPTION 'Esta unidade não pertence à empresa do setor';
  END IF;
  IF (TG_OP = 'INSERT' OR NEW.unidade_id IS DISTINCT FROM OLD.unidade_id)
     AND NEW.unidade_id IS DISTINCT FROM public.get_minha_unidade_id() AND NOT public.estoque_ve_todos_setores() THEN
    RAISE EXCEPTION 'Somente administrador pode definir a unidade do setor';
  END IF;
  RETURN NEW;
END $function$;
DROP TRIGGER IF EXISTS estoque_setor_definir_unidade ON public.estoque_setores;
CREATE TRIGGER estoque_setor_definir_unidade BEFORE INSERT OR UPDATE OF unidade_id ON public.estoque_setores
  FOR EACH ROW EXECUTE FUNCTION public.estoque_setor_definir_unidade();

-- One picking slot per order and sector.
CREATE TABLE IF NOT EXISTS public.estoque_separacao_vagas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  estabelecimento_id uuid NOT NULL,
  separacao_id uuid NOT NULL REFERENCES public.estoque_separacoes(id) ON DELETE CASCADE,
  setor_id uuid NOT NULL REFERENCES public.estoque_setores(id) ON DELETE CASCADE,
  vaga_id uuid NOT NULL REFERENCES public.estoque_localizacoes(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (separacao_id, setor_id)
);
CREATE INDEX IF NOT EXISTS estoque_separacao_vagas_vaga_idx ON public.estoque_separacao_vagas (vaga_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.estoque_separacao_vagas TO authenticated;
GRANT ALL ON public.estoque_separacao_vagas TO service_role;
ALTER TABLE public.estoque_separacao_vagas ENABLE ROW LEVEL SECURITY;
CREATE POLICY estoque_separacao_vagas_internos ON public.estoque_separacao_vagas FOR ALL TO authenticated
  USING ((SELECT public.is_usuario_interno((SELECT auth.uid()))) AND estabelecimento_id = (SELECT public.get_auth_user_estabelecimento_id()))
  WITH CHECK ((SELECT public.is_usuario_interno((SELECT auth.uid()))) AND estabelecimento_id = (SELECT public.get_auth_user_estabelecimento_id()));

INSERT INTO public.estoque_separacao_vagas (estabelecimento_id, separacao_id, setor_id, vaga_id)
SELECT s.estabelecimento_id, s.id, l.setor_id, l.id
FROM public.estoque_separacoes s JOIN public.estoque_localizacoes l ON l.id = s.vaga_id
ON CONFLICT DO NOTHING;

CREATE OR REPLACE FUNCTION public.estoque_separacao_voltar_ao_esvaziar()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.localizacao_id = OLD.localizacao_id THEN
    RETURN NULL;
  END IF;
  -- The slot still holds material: the order stays separated.
  IF EXISTS (SELECT 1 FROM public.estoque_produto_localizacoes WHERE localizacao_id = OLD.localizacao_id) THEN
    RETURN NULL;
  END IF;
  -- Emptied picking slot: it is released (finished orders keep their record).
  DELETE FROM public.estoque_separacao_vagas v
  USING public.estoque_separacoes s, public.orcamentos o
  WHERE v.vaga_id = OLD.localizacao_id AND s.id = v.separacao_id AND o.id = s.orcamento_id AND o.etapa IN ('pedido', 'a_faturar');
  -- No slot of the order holds material any more: the order goes back to picking.
  DELETE FROM public.estoque_separacoes s
  USING public.orcamentos o
  WHERE s.vaga_id = OLD.localizacao_id AND o.id = s.orcamento_id AND o.etapa IN ('pedido', 'a_faturar')
    AND NOT EXISTS (SELECT 1 FROM public.estoque_separacao_vagas v WHERE v.separacao_id = s.id);
  -- Other sectors still hold the order: one of their slots becomes its main slot.
  UPDATE public.estoque_separacoes s
  SET vaga_id = (SELECT v.vaga_id FROM public.estoque_separacao_vagas v WHERE v.separacao_id = s.id ORDER BY v.created_at, v.id LIMIT 1)
  FROM public.orcamentos o
  WHERE s.vaga_id = OLD.localizacao_id AND o.id = s.orcamento_id AND o.etapa IN ('pedido', 'a_faturar');
  RETURN NULL;
END;
$function$;

CREATE OR REPLACE FUNCTION public.estoque_confirmar_coleta(p_orcamento uuid, p_produto uuid, p_origem uuid, p_quantidade numeric, p_vaga uuid DEFAULT NULL::uuid, p_fechar boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE
  v_est uuid;
  v_usuario uuid;
  v_sep public.estoque_separacoes%ROWTYPE;
  v_vaga uuid;
  v_setor uuid;
  v_setor_nome text;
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

  -- The material stays in its sector: the order has one picking slot in each sector it is picked from.
  SELECT l.setor_id, s.nome INTO v_setor, v_setor_nome
  FROM public.estoque_localizacoes l JOIN public.estoque_setores s ON s.id = l.setor_id
  WHERE l.id = p_origem AND l.estabelecimento_id = v_est;
  IF v_setor IS NULL THEN RAISE EXCEPTION 'Endereço de origem não encontrado'; END IF;
  IF v_sep.id IS NOT NULL THEN
    SELECT vaga_id INTO v_vaga FROM public.estoque_separacao_vagas WHERE separacao_id = v_sep.id AND setor_id = v_setor;
  END IF;
  IF v_vaga IS NULL THEN
    -- Only fixed floor slots the user marked as picking slots in the sector plan (reserved "separacao" entry).
    SELECT l.id INTO v_vaga
    FROM public.estoque_localizacoes l
    JOIN public.estoque_setores s ON s.id = l.setor_id
    WHERE l.estabelecimento_id = v_est AND l.setor_id = v_setor AND NOT l.temporaria AND l.posicao BETWEEN 2001 AND 2200 AND l.id <> p_origem
      AND (s.planta_modulos -> 'separacao' -> 'vagas' ->> l.posicao::text) = '1'
      AND NOT EXISTS (SELECT 1 FROM public.estoque_produto_localizacoes v WHERE v.localizacao_id = l.id)
      AND NOT EXISTS (SELECT 1 FROM public.estoque_separacao_vagas x JOIN public.estoque_separacoes sx ON sx.id = x.separacao_id WHERE x.vaga_id = l.id AND sx.status = 'em_separacao')
    ORDER BY (l.id IS NOT DISTINCT FROM p_vaga) DESC, l.posicao, l.id
    LIMIT 1;
    IF v_vaga IS NULL THEN
      RAISE EXCEPTION 'Nenhuma vaga de separação disponível no setor %. Libere uma vaga ou marque outra vaga fixa como separação no Editar.', v_setor_nome;
    END IF;
    IF v_sep.id IS NULL THEN
      INSERT INTO public.estoque_separacoes (estabelecimento_id, orcamento_id, vaga_id, criado_por)
      VALUES (v_est, p_orcamento, v_vaga, v_usuario) RETURNING * INTO v_sep;
    ELSIF v_sep.vaga_id IS NULL THEN
      UPDATE public.estoque_separacoes SET vaga_id = v_vaga WHERE id = v_sep.id;
    END IF;
    INSERT INTO public.estoque_separacao_vagas (estabelecimento_id, separacao_id, setor_id, vaga_id) VALUES (v_est, v_sep.id, v_setor, v_vaga);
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