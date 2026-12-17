CREATE OR REPLACE FUNCTION public.estoque_palete_validar() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_usuario uuid := public.get_current_usuario_id_safe();
BEGIN
  IF NEW.base_id IS NOT NULL AND (TG_OP = 'INSERT' OR NEW.base_id IS DISTINCT FROM OLD.base_id)
     AND NOT EXISTS (SELECT 1 FROM public.estoque_embalagens e WHERE e.id = NEW.base_id AND e.estabelecimento_id = NEW.estabelecimento_id AND e.tipo = 'palete') THEN
    RAISE EXCEPTION 'Tipo de palete não encontrado nesta empresa';
  END IF;
  IF TG_OP = 'INSERT' THEN
    IF NOT EXISTS (SELECT 1 FROM public.orcamentos o WHERE o.id = NEW.orcamento_id AND o.estabelecimento_id = NEW.estabelecimento_id) THEN
      RAISE EXCEPTION 'Pedido não encontrado para montar o palete';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.estoque_separacoes s JOIN public.estoque_separacao_coletas c ON c.separacao_id = s.id WHERE s.orcamento_id = NEW.orcamento_id) THEN
      RAISE EXCEPTION 'Este pedido ainda não tem material separado para montar o palete';
    END IF;
    NEW.criado_por := v_usuario; NEW.fechado_em := NULL; NEW.fechado_por := NULL;
    RETURN NEW;
  END IF;
  IF NEW.orcamento_id <> OLD.orcamento_id OR NEW.estabelecimento_id <> OLD.estabelecimento_id OR NEW.numero <> OLD.numero THEN
    RAISE EXCEPTION 'O pedido e o número do palete não podem ser alterados';
  END IF;
  NEW.criado_por := OLD.criado_por;
  IF NEW.fechado_em IS NOT NULL AND OLD.fechado_em IS NULL THEN
    IF NOT EXISTS (SELECT 1 FROM public.estoque_separacao_palete_itens i WHERE i.palete_id = NEW.id) THEN
      RAISE EXCEPTION 'Coloque pelo menos uma caixa ou um produto no palete antes de fechar';
    END IF;
    NEW.fechado_em := now(); NEW.fechado_por := v_usuario;
  ELSIF NEW.fechado_em IS NULL THEN
    NEW.fechado_por := NULL;
  ELSE
    -- A closed pallet keeps its closing data; its type may only be cleared when the type is removed from the register.
    NEW.fechado_em := OLD.fechado_em; NEW.fechado_por := OLD.fechado_por;
    IF NEW.base_id IS NOT NULL AND NEW.base_id IS DISTINCT FROM OLD.base_id THEN RAISE EXCEPTION 'Palete fechado: reabra o palete para trocar o tipo'; END IF;
  END IF;
  RETURN NEW;
END $$;

-- A box on a pallet leaves the pallet before it can be deleted; removing the whole order takes everything along.
CREATE OR REPLACE FUNCTION public.estoque_volume_excluir_no_palete() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_numero integer;
BEGIN
  SELECT p.numero INTO v_numero FROM public.estoque_separacao_palete_itens i JOIN public.estoque_separacao_paletes p ON p.id = i.palete_id WHERE i.volume_id = OLD.id;
  IF FOUND AND EXISTS (SELECT 1 FROM public.orcamentos o WHERE o.id = OLD.orcamento_id) THEN
    RAISE EXCEPTION 'Este volume está no palete %: tire-o do palete antes de excluir', v_numero;
  END IF;
  RETURN OLD;
END $$;
REVOKE ALL ON FUNCTION public.estoque_volume_excluir_no_palete() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER estoque_volume_excluir_no_palete BEFORE DELETE ON public.estoque_separacao_volumes
  FOR EACH ROW EXECUTE FUNCTION public.estoque_volume_excluir_no_palete();

CREATE OR REPLACE FUNCTION public.estoque_palete_item_validar() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE p record; v record; v_coletado numeric; v_embalado numeric; v_paletizado numeric;
BEGIN
  IF TG_OP = 'DELETE' THEN
    -- When the box itself is already gone (the whole order is being removed) the row just follows it.
    IF OLD.volume_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.estoque_separacao_volumes x WHERE x.id = OLD.volume_id) THEN RETURN OLD; END IF;
    SELECT * INTO p FROM public.estoque_separacao_paletes WHERE id = OLD.palete_id;
    IF FOUND AND p.fechado_em IS NOT NULL THEN RAISE EXCEPTION 'Palete fechado: reabra o palete para alterar o conteúdo'; END IF;
    RETURN OLD;
  END IF;
  SELECT * INTO p FROM public.estoque_separacao_paletes WHERE id = NEW.palete_id FOR UPDATE;
  IF NOT FOUND OR p.estabelecimento_id <> NEW.estabelecimento_id THEN RAISE EXCEPTION 'Palete não encontrado'; END IF;
  IF p.fechado_em IS NOT NULL THEN RAISE EXCEPTION 'Palete fechado: reabra o palete para alterar o conteúdo'; END IF;
  IF TG_OP = 'UPDATE' AND (NEW.palete_id <> OLD.palete_id OR NEW.volume_id IS DISTINCT FROM OLD.volume_id OR NEW.produto_id IS DISTINCT FROM OLD.produto_id) THEN
    RAISE EXCEPTION 'O palete e o item não podem ser alterados';
  END IF;
  IF NEW.volume_id IS NOT NULL THEN
    SELECT * INTO v FROM public.estoque_separacao_volumes WHERE id = NEW.volume_id FOR UPDATE;
    IF NOT FOUND OR v.orcamento_id <> p.orcamento_id THEN RAISE EXCEPTION 'Esta caixa não é do pedido do palete'; END IF;
    IF v.fechado_em IS NULL THEN RAISE EXCEPTION 'Feche a caixa antes de colocar no palete'; END IF;
    NEW.quantidade := 1;
  ELSE
    PERFORM pg_advisory_xact_lock(hashtextextended(p.orcamento_id::text || ':' || NEW.produto_id::text, 0));
    IF NOT EXISTS (SELECT 1 FROM public.produtos x WHERE x.id = NEW.produto_id AND x.estabelecimento_id = NEW.estabelecimento_id) THEN RAISE EXCEPTION 'Produto não encontrado nesta empresa'; END IF;
    SELECT COALESCE(SUM(c.quantidade), 0) INTO v_coletado
    FROM public.estoque_separacao_coletas c JOIN public.estoque_separacoes s ON s.id = c.separacao_id
    WHERE s.orcamento_id = p.orcamento_id AND c.produto_id = NEW.produto_id;
    SELECT COALESCE(SUM(i.quantidade), 0) INTO v_embalado
    FROM public.estoque_separacao_volume_itens i JOIN public.estoque_separacao_volumes o ON o.id = i.volume_id
    WHERE o.orcamento_id = p.orcamento_id AND i.produto_id = NEW.produto_id;
    SELECT COALESCE(SUM(i.quantidade), 0) INTO v_paletizado
    FROM public.estoque_separacao_palete_itens i JOIN public.estoque_separacao_paletes o ON o.id = i.palete_id
    WHERE o.orcamento_id = p.orcamento_id AND i.produto_id = NEW.produto_id AND i.id <> NEW.id;
    IF v_embalado + v_paletizado + NEW.quantidade > v_coletado + 0.000001 THEN
      RAISE EXCEPTION 'Quantidade maior que a disponível: foram separados %, % estão em caixas e % soltos em paletes', v_coletado, v_embalado, v_paletizado;
    END IF;
  END IF;
  NEW.colocado_por := public.get_current_usuario_id_safe();
  RETURN NEW;
END $$;