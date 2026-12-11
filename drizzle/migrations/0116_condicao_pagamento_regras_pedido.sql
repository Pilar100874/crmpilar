ALTER TABLE public.condicoes_pagamento ADD COLUMN IF NOT EXISTS a_vista boolean NOT NULL DEFAULT false;
CREATE UNIQUE INDEX IF NOT EXISTS condicoes_pagamento_a_vista_unica ON public.condicoes_pagamento (estabelecimento_id) WHERE a_vista;

INSERT INTO public.condicoes_pagamento (estabelecimento_id, nome, descricao, valor_minimo, valor_maximo, ativo, parcelas, intervalo_dias, a_vista)
SELECT e.id, 'À vista', 'Pagamento à vista. Obrigatória na primeira compra do cliente.', 0, NULL, true, 1, 0, true
  FROM public.estabelecimentos e
 WHERE NOT EXISTS (SELECT 1 FROM public.condicoes_pagamento c WHERE c.estabelecimento_id = e.id AND c.a_vista);

CREATE OR REPLACE FUNCTION public.condicoes_pagamento_semear_a_vista()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  INSERT INTO public.condicoes_pagamento (estabelecimento_id, nome, descricao, valor_minimo, valor_maximo, ativo, parcelas, intervalo_dias, a_vista)
  VALUES (NEW.id, 'À vista', 'Pagamento à vista. Obrigatória na primeira compra do cliente.', 0, NULL, true, 1, 0, true)
  ON CONFLICT DO NOTHING;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS condicoes_pagamento_semear_a_vista ON public.estabelecimentos;
CREATE TRIGGER condicoes_pagamento_semear_a_vista AFTER INSERT ON public.estabelecimentos
  FOR EACH ROW EXECUTE FUNCTION public.condicoes_pagamento_semear_a_vista();

CREATE OR REPLACE FUNCTION public.condicoes_pagamento_proteger_a_vista()
RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public' AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.a_vista AND EXISTS (SELECT 1 FROM public.estabelecimentos e WHERE e.id = OLD.estabelecimento_id) THEN
      RAISE EXCEPTION 'A condição à vista não pode ser excluída: ela é usada na primeira compra do cliente';
    END IF;
    RETURN OLD;
  END IF;
  NEW.a_vista := OLD.a_vista;
  IF OLD.a_vista THEN NEW.ativo := true; END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS condicoes_pagamento_proteger_a_vista ON public.condicoes_pagamento;
CREATE TRIGGER condicoes_pagamento_proteger_a_vista BEFORE UPDATE OR DELETE ON public.condicoes_pagamento
  FOR EACH ROW EXECUTE FUNCTION public.condicoes_pagamento_proteger_a_vista();

-- Pendência da condição de pagamento: fora da faixa de valor, inativa, ou não à vista na primeira compra
CREATE OR REPLACE FUNCTION public.orcamento_pendencia_condicao(p_orcamento uuid, p_empresa uuid, p_valor numeric, p_condicao uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE c record; v_primeira boolean; v_valor numeric := coalesce(p_valor, 0); v_motivo text;
BEGIN
  IF p_condicao IS NULL THEN RETURN '[]'::jsonb; END IF;
  SELECT nome, coalesce(valor_minimo, 0) AS minimo, valor_maximo AS maximo, coalesce(ativo, true) AS ativo, a_vista INTO c
    FROM public.condicoes_pagamento WHERE id = p_condicao;
  IF NOT FOUND THEN RETURN '[]'::jsonb; END IF;
  v_primeira := p_empresa IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.orcamentos o
     WHERE o.empresa_id = p_empresa AND o.id <> p_orcamento AND o.etapa IN ('pedido','a_faturar','finalizado'));
  IF v_primeira AND NOT c.a_vista THEN v_motivo := 'Primeira compra exige pagamento à vista';
  ELSIF NOT c.ativo THEN v_motivo := 'Condição de pagamento inativa';
  ELSIF v_valor < c.minimo THEN v_motivo := 'Valor do pedido abaixo do mínimo da condição';
  ELSIF c.maximo IS NOT NULL AND v_valor > c.maximo THEN v_motivo := 'Valor do pedido acima do máximo da condição';
  END IF;
  IF v_motivo IS NULL THEN RETURN '[]'::jsonb; END IF;
  RETURN jsonb_build_array(jsonb_build_object('tipo', 'condicao_fora_regra', 'detalhe', left(c.nome, 80) || ': ' || v_motivo));
END $$;
REVOKE ALL ON FUNCTION public.orcamento_pendencia_condicao(uuid, uuid, numeric, uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.orcamento_controlar_estagio()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_fechados text[] := ARRAY['pedido','a_faturar','finalizado'];
  v_privilegiado boolean := auth.role() IS NULL OR auth.role() = 'service_role';
  v_usr uuid; v_pend jsonb; v_frete jsonb := '[]'::jsonb; v_base jsonb;
BEGIN
  IF v_privilegiado THEN RETURN NEW; END IF;
  SELECT id INTO v_usr FROM public.usuarios WHERE auth_user_id = auth.uid() LIMIT 1;

  IF TG_OP = 'INSERT' THEN
    IF NEW.etapa = ANY (v_fechados) OR NEW.etapa = 'aguardando_aprovacao' THEN NEW.etapa := 'orcamento'; END IF;
    NEW.pendencias_aprovacao := '[]'::jsonb; NEW.aprovado_por := NULL; NEW.aprovado_em := NULL;
    RETURN NEW;
  END IF;

  IF NEW.etapa IS NOT DISTINCT FROM OLD.etapa THEN
    -- Trocar a condição de pagamento de um pedido refaz a conferência; já liberado para faturar não troca
    IF NEW.condicao_pagamento_id IS DISTINCT FROM OLD.condicao_pagamento_id AND OLD.etapa IN ('a_faturar','finalizado') THEN
      NEW.condicao_pagamento_id := OLD.condicao_pagamento_id;
    END IF;
    IF NEW.condicao_pagamento_id IS DISTINCT FROM OLD.condicao_pagamento_id AND OLD.etapa IN ('pedido','aguardando_aprovacao') THEN
      IF jsonb_typeof(OLD.pendencias_aprovacao) = 'array' THEN
        SELECT coalesce(jsonb_agg(e), '[]'::jsonb) INTO v_frete FROM jsonb_array_elements(OLD.pendencias_aprovacao) e WHERE e->>'tipo' = 'frete_nao_coberto';
      END IF;
      v_pend := public.orcamento_pendencias_servidor(NEW.id, NEW.empresa_id, NEW.valor_total, v_usr)
        || public.orcamento_pendencia_condicao(NEW.id, NEW.empresa_id, NEW.valor_total, NEW.condicao_pagamento_id) || v_frete;
      NEW.aprovado_por := NULL; NEW.aprovado_em := NULL; NEW.pendencias_aprovacao := v_pend;
      NEW.etapa := CASE WHEN jsonb_array_length(v_pend) > 0 THEN 'aguardando_aprovacao' ELSE 'pedido' END;
      RETURN NEW;
    END IF;
    NEW.pendencias_aprovacao := OLD.pendencias_aprovacao; NEW.aprovado_por := OLD.aprovado_por; NEW.aprovado_em := OLD.aprovado_em;
    RETURN NEW;
  END IF;

  -- Aprovação: sai de "aguardando aprovação" para pedido em diante
  IF OLD.etapa = 'aguardando_aprovacao' AND NEW.etapa = ANY (v_fechados) THEN
    IF NOT public.pedido_usuario_aprovador() THEN
      RAISE EXCEPTION 'Somente administrador ou gestor pode aprovar o pedido';
    END IF;
    NEW.condicao_pagamento_id := OLD.condicao_pagamento_id;
    NEW.pendencias_aprovacao := OLD.pendencias_aprovacao; NEW.aprovado_por := v_usr; NEW.aprovado_em := now();
    RETURN NEW;
  END IF;

  -- Entre estágios já liberados (pedido, a faturar, finalizado)
  IF OLD.etapa = ANY (v_fechados) AND NEW.etapa = ANY (v_fechados) THEN
    NEW.condicao_pagamento_id := OLD.condicao_pagamento_id;
    NEW.pendencias_aprovacao := OLD.pendencias_aprovacao; NEW.aprovado_por := OLD.aprovado_por; NEW.aprovado_em := OLD.aprovado_em;
    RETURN NEW;
  END IF;

  -- Virar pedido (ou pedir aprovação): confere as regras
  IF NEW.etapa = ANY (v_fechados) OR NEW.etapa = 'aguardando_aprovacao' THEN
    v_base := CASE WHEN OLD.etapa = ANY (v_fechados) THEN OLD.pendencias_aprovacao ELSE NEW.pendencias_aprovacao END;
    IF jsonb_typeof(v_base) = 'array' THEN
      SELECT coalesce(jsonb_agg(jsonb_build_object('tipo', 'frete_nao_coberto', 'detalhe', left(coalesce(e->>'detalhe', 'Frete CIF não coberto'), 200))), '[]'::jsonb)
        INTO v_frete FROM jsonb_array_elements(v_base) e WHERE e->>'tipo' = 'frete_nao_coberto';
    END IF;
    v_pend := public.orcamento_pendencias_servidor(NEW.id, NEW.empresa_id, NEW.valor_total, v_usr)
      || public.orcamento_pendencia_condicao(NEW.id, NEW.empresa_id, NEW.valor_total, NEW.condicao_pagamento_id) || v_frete;
    NEW.aprovado_por := NULL; NEW.aprovado_em := NULL;
    IF jsonb_array_length(v_pend) > 0 THEN
      NEW.etapa := 'aguardando_aprovacao'; NEW.pendencias_aprovacao := v_pend;
    ELSE
      NEW.pendencias_aprovacao := '[]'::jsonb;
      IF NEW.etapa = 'aguardando_aprovacao' THEN NEW.etapa := 'pedido'; END IF;
    END IF;
    RETURN NEW;
  END IF;

  -- Voltar para orçamento/negociação/perdido
  IF OLD.etapa IN ('a_faturar','finalizado') AND NOT public.pedido_usuario_aprovador() THEN
    RAISE EXCEPTION 'Somente administrador ou gestor pode reabrir um pedido liberado para faturamento';
  END IF;
  NEW.pendencias_aprovacao := '[]'::jsonb; NEW.aprovado_por := NULL; NEW.aprovado_em := NULL;
  RETURN NEW;
END $function$;