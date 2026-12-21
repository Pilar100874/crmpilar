
CREATE OR REPLACE FUNCTION public.producao_concluir_ordem(p_ordem uuid, p_baixas jsonb DEFAULT '[]'::jsonb)
RETURNS void LANGUAGE plpgsql SET search_path = public AS $$
DECLARE o producao_ordens%ROWTYPE; b jsonb; prod uuid; qtd numeric; uid uuid := get_current_usuario_id_safe();
BEGIN
  SELECT * INTO o FROM producao_ordens WHERE id = p_ordem FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Ordem de produção não encontrada'; END IF;
  IF o.status NOT IN ('aberta','em_producao') THEN RAISE EXCEPTION 'A ordem já foi concluída ou cancelada'; END IF;
  IF o.quantidade_produzida <= 0 THEN RAISE EXCEPTION 'Aponte a produção antes de concluir a ordem'; END IF;

  INSERT INTO estoque_movimentos (estabelecimento_id, produto_id, unidade_id, tipo, origem, quantidade, documento, observacao, usuario_id)
  VALUES (o.estabelecimento_id, o.produto_id, coalesce(o.reposicao_unidade_id, o.unidade_id), 'entrada', 'producao', o.quantidade_produzida, 'OP ' || o.numero, 'Entrada do produto acabado', uid);

  FOR b IN SELECT * FROM jsonb_array_elements(coalesce(p_baixas, '[]'::jsonb)) LOOP
    prod := (b->>'produto_id')::uuid; qtd := (b->>'quantidade')::numeric;
    CONTINUE WHEN qtd IS NULL OR qtd <= 0;
    IF prod = o.produto_id THEN RAISE EXCEPTION 'O produto acabado não pode ser baixado como matéria-prima'; END IF;
    IF EXISTS (SELECT 1 FROM producao_bobinas bo WHERE bo.estabelecimento_id = o.estabelecimento_id AND bo.produto_id = prod
                 AND (bo.retirada_em IS NULL OR EXISTS (SELECT 1 FROM producao_bobina_usos us WHERE us.bobina_id = bo.id AND us.ordem_id = o.id))) THEN
      RAISE EXCEPTION 'Matéria-prima controlada por bobina é baixada quando a bobina é retirada e pesada';
    END IF;
    INSERT INTO estoque_movimentos (estabelecimento_id, produto_id, unidade_id, tipo, origem, quantidade, documento, observacao, usuario_id)
    VALUES (o.estabelecimento_id, prod, o.unidade_id, 'saida', 'producao', qtd, 'OP ' || o.numero, 'Matéria-prima usada na produção', uid);
  END LOOP;

  PERFORM set_config('producao.concluindo', '1', true);
  UPDATE producao_ordens SET status = 'concluida', estoque_lancado_em = now() WHERE id = o.id;
  PERFORM set_config('producao.concluindo', '', true);
END $$;

CREATE OR REPLACE FUNCTION public.producao_ordem_proteger_exclusao() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF OLD.estoque_lancado_em IS NOT NULL THEN
    RAISE EXCEPTION 'A ordem concluída já movimentou o estoque e não pode ser excluída';
  END IF;
  RETURN OLD;
END $$;
CREATE TRIGGER producao_ordens_proteger_exclusao BEFORE DELETE ON public.producao_ordens FOR EACH ROW EXECUTE FUNCTION public.producao_ordem_proteger_exclusao();
