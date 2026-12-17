ALTER TABLE public.estoque_separacao_volume_itens ADD COLUMN codigo_lido text;
CREATE UNIQUE INDEX estoque_separacao_volume_unico_aberto ON public.estoque_separacao_volumes (orcamento_id) WHERE fechado_em IS NULL;
CREATE OR REPLACE FUNCTION public.estoque_volume_item_validar() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v record; v_coletado numeric; v_embalado numeric; v_exige boolean;
BEGIN
  IF TG_OP = 'DELETE' THEN
    SELECT * INTO v FROM public.estoque_separacao_volumes WHERE id = OLD.volume_id;
    IF FOUND AND v.fechado_em IS NOT NULL THEN RAISE EXCEPTION 'Volume fechado: reabra o volume para alterar os itens'; END IF;
    RETURN OLD;
  END IF;
  SELECT * INTO v FROM public.estoque_separacao_volumes WHERE id = NEW.volume_id FOR UPDATE;
  IF NOT FOUND OR v.estabelecimento_id <> NEW.estabelecimento_id THEN RAISE EXCEPTION 'Volume não encontrado'; END IF;
  IF v.fechado_em IS NOT NULL THEN RAISE EXCEPTION 'Volume fechado: reabra o volume para alterar os itens'; END IF;
  IF TG_OP = 'UPDATE' AND (NEW.volume_id <> OLD.volume_id OR NEW.produto_id <> OLD.produto_id) THEN
    RAISE EXCEPTION 'O volume e o produto do item não podem ser alterados';
  END IF;
  -- Serializes the quantity check of the same product and order even across different volumes.
  PERFORM pg_advisory_xact_lock(hashtextextended(v.orcamento_id::text || ':' || NEW.produto_id::text, 0));
  SELECT exige_leitura_separacao INTO v_exige FROM public.produtos WHERE id = NEW.produto_id AND estabelecimento_id = NEW.estabelecimento_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Produto não encontrado nesta empresa'; END IF;
  IF TG_OP = 'UPDATE' AND NEW.codigo_lido IS NULL AND OLD.lido THEN NEW.codigo_lido := OLD.codigo_lido; END IF;
  NEW.lido := NEW.codigo_lido IS NOT NULL AND public.estoque_produto_confere_codigo(NEW.produto_id, NEW.codigo_lido);
  IF v_exige AND NOT NEW.lido THEN
    RAISE EXCEPTION 'Este produto só pode ser embalado depois da leitura de um código válido dele (QR ou código de barras)';
  END IF;
  SELECT COALESCE(SUM(c.quantidade), 0) INTO v_coletado
  FROM public.estoque_separacao_coletas c JOIN public.estoque_separacoes s ON s.id = c.separacao_id
  WHERE s.orcamento_id = v.orcamento_id AND c.produto_id = NEW.produto_id;
  SELECT COALESCE(SUM(i.quantidade), 0) INTO v_embalado
  FROM public.estoque_separacao_volume_itens i JOIN public.estoque_separacao_volumes o ON o.id = i.volume_id
  WHERE o.orcamento_id = v.orcamento_id AND i.produto_id = NEW.produto_id AND i.id <> NEW.id;
  IF v_embalado + NEW.quantidade > v_coletado + 0.000001 THEN
    RAISE EXCEPTION 'Quantidade maior que a separada: foram separados % e já estão embalados %', v_coletado, v_embalado;
  END IF;
  NEW.conferido_por := public.get_current_usuario_id_safe();
  RETURN NEW;
END $$;
CREATE OR REPLACE FUNCTION public.estoque_volume_embalagem_da_empresa() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.embalagem_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.estoque_embalagens e WHERE e.id = NEW.embalagem_id AND e.estabelecimento_id = NEW.estabelecimento_id) THEN
    RAISE EXCEPTION 'A embalagem não é desta empresa';
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.estoque_volume_embalagem_da_empresa() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER estoque_volume_embalagem_empresa BEFORE INSERT OR UPDATE ON public.estoque_separacao_volumes
  FOR EACH ROW EXECUTE FUNCTION public.estoque_volume_embalagem_da_empresa();