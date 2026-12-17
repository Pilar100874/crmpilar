ALTER TABLE public.estoque_separacao_palete_itens ADD COLUMN quantidade_lida numeric NOT NULL DEFAULT 0 CHECK (quantidade_lida >= 0);
UPDATE public.estoque_separacao_palete_itens SET quantidade_lida = quantidade WHERE lido;

CREATE OR REPLACE FUNCTION public.estoque_palete_item_validar() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE p record; v record; v_coletado numeric; v_embalado numeric; v_paletizado numeric; v_exige boolean; v_valido boolean;
  -- The reading comes only from the pallet RPC, through a transaction setting; values written straight to the columns are ignored.
  v_codigo text := NULLIF(current_setting('app.palete_leitura', true), '');
BEGIN
  IF TG_OP = 'DELETE' THEN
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
    -- The box label carries the order and the volume number; typing "V3", "V 03" or "volume 3" also confers it.
    v_valido := v_codigo IS NOT NULL AND (
      regexp_replace(upper(btrim(v_codigo)), '^V(OL(UME)?)?\s*0*', '') = v.numero::text
      OR (position(v.orcamento_id::text IN v_codigo) > 0 AND v_codigo ~ ('(^|[?&])volume=' || v.numero || '($|&)')));
    IF TG_OP = 'INSERT' THEN NEW.quantidade_lida := CASE WHEN v_valido THEN 1 ELSE 0 END; NEW.codigo_lido := CASE WHEN v_valido THEN v_codigo END;
    ELSE NEW.quantidade_lida := GREATEST(OLD.quantidade_lida, CASE WHEN v_valido THEN 1 ELSE 0 END); NEW.codigo_lido := CASE WHEN v_valido THEN v_codigo ELSE OLD.codigo_lido END; END IF;
  ELSE
    PERFORM pg_advisory_xact_lock(hashtextextended(p.orcamento_id::text || ':' || NEW.produto_id::text, 0));
    SELECT exige_leitura_separacao INTO v_exige FROM public.produtos x WHERE x.id = NEW.produto_id AND x.estabelecimento_id = NEW.estabelecimento_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'Produto não encontrado nesta empresa'; END IF;
    v_valido := v_codigo IS NOT NULL AND public.estoque_produto_confere_codigo(NEW.produto_id, v_codigo);
    -- Only the units that came with a valid reading count as read; a decrease never leaves more read than present.
    IF TG_OP = 'INSERT' THEN NEW.quantidade_lida := CASE WHEN v_valido THEN NEW.quantidade ELSE 0 END; NEW.codigo_lido := CASE WHEN v_valido THEN v_codigo END;
    ELSE
      NEW.quantidade_lida := LEAST(NEW.quantidade, OLD.quantidade_lida + CASE WHEN v_valido THEN GREATEST(NEW.quantidade - OLD.quantidade, 0) ELSE 0 END);
      NEW.codigo_lido := CASE WHEN v_valido THEN v_codigo ELSE OLD.codigo_lido END;
    END IF;
    IF v_exige AND NEW.quantidade_lida < NEW.quantidade - 0.000001 THEN
      RAISE EXCEPTION 'Este produto só pode ir para o palete depois da leitura de um código válido dele (QR ou código de barras)';
    END IF;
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
  NEW.lido := NEW.quantidade_lida >= NEW.quantidade - 0.000001;
  NEW.colocado_por := public.get_current_usuario_id_safe();
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.estoque_palete_adicionar_lido(p_palete uuid, p_volume uuid, p_produto uuid, p_quantidade numeric, p_codigo text)
RETURNS numeric LANGUAGE plpgsql SET search_path = public AS $$
DECLARE p public.estoque_separacao_paletes%ROWTYPE; v_item uuid; v_total numeric;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_usuario_interno(auth.uid()) THEN RAISE EXCEPTION 'Não autenticado'; END IF;
  IF (p_volume IS NULL) = (p_produto IS NULL) THEN RAISE EXCEPTION 'Informe uma caixa ou um produto'; END IF;
  SELECT * INTO p FROM public.estoque_separacao_paletes WHERE id = p_palete AND estabelecimento_id = public.get_auth_user_estabelecimento_id() FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Palete não encontrado nesta empresa'; END IF;
  -- The code read reaches the item trigger only through this setting, and only for this statement.
  PERFORM set_config('app.palete_leitura', left(btrim(COALESCE(p_codigo, '')), 500), true);
  IF p_volume IS NOT NULL THEN
    INSERT INTO public.estoque_separacao_palete_itens (estabelecimento_id, palete_id, volume_id, quantidade) VALUES (p.estabelecimento_id, p_palete, p_volume, 1);
    v_total := 1;
  ELSE
    IF p_quantidade IS NULL OR p_quantidade <= 0 OR p_quantidade::text IN ('NaN', 'Infinity', '-Infinity') THEN RAISE EXCEPTION 'Informe uma quantidade maior que zero'; END IF;
    SELECT id INTO v_item FROM public.estoque_separacao_palete_itens WHERE palete_id = p_palete AND produto_id = p_produto;
    IF v_item IS NULL THEN
      INSERT INTO public.estoque_separacao_palete_itens (estabelecimento_id, palete_id, produto_id, quantidade) VALUES (p.estabelecimento_id, p_palete, p_produto, p_quantidade) RETURNING quantidade INTO v_total;
    ELSE
      UPDATE public.estoque_separacao_palete_itens SET quantidade = quantidade + p_quantidade WHERE id = v_item RETURNING quantidade INTO v_total;
    END IF;
  END IF;
  PERFORM set_config('app.palete_leitura', '', true);
  RETURN v_total;
END $$;