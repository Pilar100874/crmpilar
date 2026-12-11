CREATE OR REPLACE FUNCTION public.orcamento_pendencia_condicao(p_orcamento uuid, p_empresa uuid, p_valor numeric, p_condicao uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE c record; v_primeira boolean; v_valor numeric := coalesce(p_valor, 0); v_motivo text;
BEGIN
  IF p_condicao IS NULL THEN RETURN '[]'::jsonb; END IF;
  SELECT nome, coalesce(valor_minimo, 0) AS minimo, valor_maximo AS maximo, coalesce(ativo, true) AS ativo, a_vista INTO c
    FROM public.condicoes_pagamento WHERE id = p_condicao;
  IF NOT FOUND THEN RETURN '[]'::jsonb; END IF;
  -- Primeira compra: o cliente não tem nenhum outro pedido finalizado
  v_primeira := p_empresa IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.orcamentos o
     WHERE o.empresa_id = p_empresa AND o.id <> p_orcamento AND o.etapa = 'finalizado');
  IF v_primeira AND NOT c.a_vista THEN v_motivo := 'Primeira compra exige pagamento à vista';
  ELSIF NOT c.ativo THEN v_motivo := 'Condição de pagamento inativa';
  ELSIF v_valor < c.minimo THEN v_motivo := 'Valor do pedido abaixo do mínimo da condição';
  ELSIF c.maximo IS NOT NULL AND v_valor > c.maximo THEN v_motivo := 'Valor do pedido acima do máximo da condição';
  END IF;
  IF v_motivo IS NULL THEN RETURN '[]'::jsonb; END IF;
  RETURN jsonb_build_array(jsonb_build_object('tipo', 'condicao_fora_regra', 'detalhe', left(c.nome, 80) || ': ' || v_motivo));
END $$;
REVOKE ALL ON FUNCTION public.orcamento_pendencia_condicao(uuid, uuid, numeric, uuid) FROM PUBLIC, anon, authenticated;