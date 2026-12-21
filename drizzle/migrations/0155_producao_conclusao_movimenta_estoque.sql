
ALTER TABLE public.producao_ordens ADD COLUMN estoque_lancado_em timestamptz;

CREATE OR REPLACE FUNCTION public.producao_ordem_preparar() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  NEW.motivo := coalesce(NEW.motivo, CASE WHEN NEW.orcamento_id IS NOT NULL THEN 'pedido_cliente' ELSE 'reposicao_estoque' END);
  NEW.data_necessaria := coalesce(NEW.data_necessaria, NEW.data_prevista);
  IF TG_OP = 'INSERT' OR NEW.motivo IS DISTINCT FROM OLD.motivo OR NEW.orcamento_id IS DISTINCT FROM OLD.orcamento_id OR NEW.reposicao_unidade_id IS DISTINCT FROM OLD.reposicao_unidade_id THEN
    IF NEW.motivo = 'pedido_cliente' AND NEW.orcamento_id IS NULL THEN RAISE EXCEPTION 'Informe o pedido do cliente que motivou a produção'; END IF;
    IF NEW.motivo = 'reposicao_estoque' AND NEW.reposicao_unidade_id IS NULL THEN RAISE EXCEPTION 'Informe a unidade que receberá a reposição de estoque'; END IF;
  END IF;
  IF TG_OP = 'INSERT' AND NEW.sequencia = 0 THEN
    SELECT coalesce(max(sequencia), 0) + 1 INTO NEW.sequencia FROM producao_ordens WHERE estabelecimento_id = NEW.estabelecimento_id;
  END IF;
  IF TG_OP = 'UPDATE' AND OLD.estoque_lancado_em IS NOT NULL
     AND (NEW.status, NEW.quantidade_produzida, NEW.produto_id, NEW.estoque_lancado_em) IS DISTINCT FROM (OLD.status, OLD.quantidade_produzida, OLD.produto_id, OLD.estoque_lancado_em) THEN
    RAISE EXCEPTION 'A ordem concluída já movimentou o estoque e não pode ser alterada';
  END IF;
  IF NEW.status = 'concluida' AND (TG_OP = 'INSERT' OR OLD.status IS DISTINCT FROM 'concluida')
     AND coalesce(current_setting('producao.concluindo', true), '') <> '1' THEN
    RAISE EXCEPTION 'Conclua a ordem pelo botão Concluir, para lançar o estoque';
  END IF;
  IF NEW.status = 'em_producao' AND (TG_OP = 'INSERT' OR OLD.status IS DISTINCT FROM 'em_producao')
     AND EXISTS (SELECT 1 FROM producao_requisicoes q WHERE q.ordem_id = NEW.id AND q.status IN ('solicitada','entregue')) THEN
    RAISE EXCEPTION 'Confira as matérias-primas no local antes de iniciar a produção';
  END IF;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.producao_apontamento_travar() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM producao_ordens WHERE id = OLD.ordem_id AND status = 'concluida') THEN
    RAISE EXCEPTION 'A ordem já foi concluída; o apontamento não pode ser alterado';
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER producao_apontamentos_travar BEFORE UPDATE OR DELETE ON public.producao_apontamentos FOR EACH ROW EXECUTE FUNCTION public.producao_apontamento_travar();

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
    IF EXISTS (SELECT 1 FROM producao_bobina_usos us JOIN producao_bobinas bo ON bo.id = us.bobina_id WHERE us.ordem_id = o.id AND bo.produto_id = prod) THEN
      RAISE EXCEPTION 'Matéria-prima controlada por bobina é baixada quando a bobina é retirada e pesada';
    END IF;
    INSERT INTO estoque_movimentos (estabelecimento_id, produto_id, unidade_id, tipo, origem, quantidade, documento, observacao, usuario_id)
    VALUES (o.estabelecimento_id, prod, o.unidade_id, 'saida', 'producao', qtd, 'OP ' || o.numero, 'Matéria-prima usada na produção', uid);
  END LOOP;

  PERFORM set_config('producao.concluindo', '1', true);
  UPDATE producao_ordens SET status = 'concluida', estoque_lancado_em = now() WHERE id = o.id;
  PERFORM set_config('producao.concluindo', '', true);
END $$;
REVOKE EXECUTE ON FUNCTION public.producao_concluir_ordem(uuid, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.producao_concluir_ordem(uuid, jsonb) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.producao_bobina_baixar() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
DECLARE usado numeric := NEW.peso_inicial - coalesce(NEW.sobra_pesada, 0);
BEGIN
  IF OLD.retirada_em IS NULL AND NEW.retirada_em IS NOT NULL AND usado > 0 THEN
    INSERT INTO estoque_movimentos (estabelecimento_id, produto_id, unidade_id, tipo, origem, quantidade, documento, observacao, usuario_id)
    VALUES (NEW.estabelecimento_id, NEW.produto_id, (SELECT unidade_id FROM producao_maquinas WHERE id = NEW.maquina_id), 'saida', 'producao', usado,
            'Bobina ' || coalesce(nullif(btrim(NEW.identificacao), ''), left(NEW.id::text, 8)), 'Consumo real da bobina na conciliação', get_current_usuario_id_safe());
  END IF;
  RETURN NULL;
END $$;
CREATE TRIGGER producao_bobinas_baixar AFTER UPDATE ON public.producao_bobinas FOR EACH ROW EXECUTE FUNCTION public.producao_bobina_baixar();
