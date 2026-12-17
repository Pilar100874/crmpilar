ALTER TABLE public.estoque_embalagens ADD COLUMN tipo text NOT NULL DEFAULT 'caixa' CHECK (tipo IN ('caixa', 'palete'));
COMMENT ON COLUMN public.estoque_embalagens.tipo IS 'caixa = package of a volume; palete = pallet base (comprimento x largura), altura_cm = maximum load height, peso_kg = empty pallet';

CREATE TABLE public.estoque_separacao_paletes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  estabelecimento_id uuid NOT NULL REFERENCES public.estabelecimentos(id) ON DELETE CASCADE,
  orcamento_id uuid NOT NULL REFERENCES public.orcamentos(id) ON DELETE CASCADE,
  numero integer NOT NULL CHECK (numero BETWEEN 1 AND 200),
  base_id uuid REFERENCES public.estoque_embalagens(id) ON DELETE SET NULL,
  base_nome text CHECK (base_nome IS NULL OR char_length(base_nome) <= 60),
  peso_kg numeric CHECK (peso_kg IS NULL OR (peso_kg >= 0 AND peso_kg <= 100000)),
  criado_por uuid,
  fechado_por uuid,
  fechado_em timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (orcamento_id, numero)
);
CREATE INDEX estoque_separacao_paletes_estab_idx ON public.estoque_separacao_paletes (estabelecimento_id);
CREATE INDEX estoque_separacao_paletes_base_idx ON public.estoque_separacao_paletes (base_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.estoque_separacao_paletes TO authenticated;
GRANT ALL ON public.estoque_separacao_paletes TO service_role;
ALTER TABLE public.estoque_separacao_paletes ENABLE ROW LEVEL SECURITY;
CREATE POLICY estoque_separacao_paletes_internos ON public.estoque_separacao_paletes FOR ALL TO authenticated
  USING ((SELECT public.is_usuario_interno((SELECT auth.uid()))) AND estabelecimento_id = (SELECT public.get_auth_user_estabelecimento_id()))
  WITH CHECK ((SELECT public.is_usuario_interno((SELECT auth.uid()))) AND estabelecimento_id = (SELECT public.get_auth_user_estabelecimento_id()));

CREATE TABLE public.estoque_separacao_palete_itens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  estabelecimento_id uuid NOT NULL REFERENCES public.estabelecimentos(id) ON DELETE CASCADE,
  palete_id uuid NOT NULL REFERENCES public.estoque_separacao_paletes(id) ON DELETE CASCADE,
  volume_id uuid REFERENCES public.estoque_separacao_volumes(id) ON DELETE CASCADE,
  produto_id uuid REFERENCES public.produtos(id) ON DELETE CASCADE,
  quantidade numeric NOT NULL CHECK (quantidade > 0),
  colocado_por uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((volume_id IS NOT NULL) <> (produto_id IS NOT NULL))
);
CREATE UNIQUE INDEX estoque_separacao_palete_itens_volume_unico ON public.estoque_separacao_palete_itens (volume_id) WHERE volume_id IS NOT NULL;
CREATE UNIQUE INDEX estoque_separacao_palete_itens_produto_unico ON public.estoque_separacao_palete_itens (palete_id, produto_id) WHERE produto_id IS NOT NULL;
CREATE INDEX estoque_separacao_palete_itens_palete_idx ON public.estoque_separacao_palete_itens (palete_id);
CREATE INDEX estoque_separacao_palete_itens_produto_idx ON public.estoque_separacao_palete_itens (produto_id);
CREATE INDEX estoque_separacao_palete_itens_estab_idx ON public.estoque_separacao_palete_itens (estabelecimento_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.estoque_separacao_palete_itens TO authenticated;
GRANT ALL ON public.estoque_separacao_palete_itens TO service_role;
ALTER TABLE public.estoque_separacao_palete_itens ENABLE ROW LEVEL SECURITY;
CREATE POLICY estoque_separacao_palete_itens_internos ON public.estoque_separacao_palete_itens FOR ALL TO authenticated
  USING ((SELECT public.is_usuario_interno((SELECT auth.uid()))) AND estabelecimento_id = (SELECT public.get_auth_user_estabelecimento_id()))
  WITH CHECK ((SELECT public.is_usuario_interno((SELECT auth.uid()))) AND estabelecimento_id = (SELECT public.get_auth_user_estabelecimento_id()));

-- A pallet belongs to an order with picked material; closing needs content and records who closed it.
CREATE OR REPLACE FUNCTION public.estoque_palete_validar() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_usuario uuid := public.get_current_usuario_id_safe();
BEGIN
  IF NEW.base_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.estoque_embalagens e WHERE e.id = NEW.base_id AND e.estabelecimento_id = NEW.estabelecimento_id AND e.tipo = 'palete') THEN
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
    NEW.fechado_em := OLD.fechado_em; NEW.fechado_por := OLD.fechado_por;
    IF NEW.base_id IS DISTINCT FROM OLD.base_id THEN RAISE EXCEPTION 'Palete fechado: reabra o palete para trocar o tipo'; END IF;
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.estoque_palete_validar() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER estoque_palete_validar BEFORE INSERT OR UPDATE ON public.estoque_separacao_paletes
  FOR EACH ROW EXECUTE FUNCTION public.estoque_palete_validar();

-- Content only enters an open pallet: closed boxes of the same order, or loose product never beyond what was picked and is not in boxes or other pallets.
CREATE OR REPLACE FUNCTION public.estoque_palete_item_validar() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE p record; v record; v_coletado numeric; v_embalado numeric; v_paletizado numeric;
BEGIN
  IF TG_OP = 'DELETE' THEN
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
REVOKE ALL ON FUNCTION public.estoque_palete_item_validar() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER estoque_palete_item_validar BEFORE INSERT OR UPDATE OR DELETE ON public.estoque_separacao_palete_itens
  FOR EACH ROW EXECUTE FUNCTION public.estoque_palete_item_validar();

-- Adds to the pallet with the increment, never an absolute total computed from a stale screen.
CREATE OR REPLACE FUNCTION public.estoque_palete_adicionar(p_palete uuid, p_volume uuid DEFAULT NULL, p_produto uuid DEFAULT NULL, p_quantidade numeric DEFAULT NULL)
RETURNS numeric LANGUAGE plpgsql SET search_path = public AS $$
DECLARE p public.estoque_separacao_paletes%ROWTYPE; v_item uuid; v_total numeric;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_usuario_interno(auth.uid()) THEN RAISE EXCEPTION 'Não autenticado'; END IF;
  IF (p_volume IS NULL) = (p_produto IS NULL) THEN RAISE EXCEPTION 'Informe uma caixa ou um produto'; END IF;
  SELECT * INTO p FROM public.estoque_separacao_paletes WHERE id = p_palete AND estabelecimento_id = public.get_auth_user_estabelecimento_id() FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Palete não encontrado nesta empresa'; END IF;
  IF p_volume IS NOT NULL THEN
    INSERT INTO public.estoque_separacao_palete_itens (estabelecimento_id, palete_id, volume_id, quantidade) VALUES (p.estabelecimento_id, p_palete, p_volume, 1);
    RETURN 1;
  END IF;
  IF p_quantidade IS NULL OR p_quantidade <= 0 OR p_quantidade::text IN ('NaN', 'Infinity', '-Infinity') THEN RAISE EXCEPTION 'Informe uma quantidade maior que zero'; END IF;
  SELECT id INTO v_item FROM public.estoque_separacao_palete_itens WHERE palete_id = p_palete AND produto_id = p_produto;
  IF v_item IS NULL THEN
    INSERT INTO public.estoque_separacao_palete_itens (estabelecimento_id, palete_id, produto_id, quantidade) VALUES (p.estabelecimento_id, p_palete, p_produto, p_quantidade) RETURNING quantidade INTO v_total;
  ELSE
    UPDATE public.estoque_separacao_palete_itens SET quantidade = quantidade + p_quantidade WHERE id = v_item RETURNING quantidade INTO v_total;
  END IF;
  RETURN v_total;
END $$;
REVOKE ALL ON FUNCTION public.estoque_palete_adicionar(uuid, uuid, uuid, numeric) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.estoque_palete_adicionar(uuid, uuid, uuid, numeric) TO authenticated;

-- Boxes: what is loose on pallets no longer fits in a box, and a box on a pallet cannot be reopened.
CREATE OR REPLACE FUNCTION public.estoque_volume_item_validar()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE v record; v_coletado numeric; v_embalado numeric; v_paletizado numeric; v_exige boolean;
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
  -- Serializes the quantity check of the same product and order even across different volumes and pallets.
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
  SELECT COALESCE(SUM(i.quantidade), 0) INTO v_paletizado
  FROM public.estoque_separacao_palete_itens i JOIN public.estoque_separacao_paletes o ON o.id = i.palete_id
  WHERE o.orcamento_id = v.orcamento_id AND i.produto_id = NEW.produto_id;
  IF v_embalado + v_paletizado + NEW.quantidade > v_coletado + 0.000001 THEN
    RAISE EXCEPTION 'Quantidade maior que a separada: foram separados %, já estão embalados % e soltos em paletes %', v_coletado, v_embalado, v_paletizado;
  END IF;
  NEW.conferido_por := public.get_current_usuario_id_safe();
  RETURN NEW;
END $function$;

CREATE OR REPLACE FUNCTION public.estoque_volume_no_palete() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_numero integer;
BEGIN
  IF NEW.fechado_em IS NULL AND OLD.fechado_em IS NOT NULL THEN
    SELECT p.numero INTO v_numero FROM public.estoque_separacao_palete_itens i JOIN public.estoque_separacao_paletes p ON p.id = i.palete_id WHERE i.volume_id = NEW.id;
    IF FOUND THEN RAISE EXCEPTION 'Este volume está no palete %: tire-o do palete antes de reabrir', v_numero; END IF;
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.estoque_volume_no_palete() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER estoque_volume_no_palete BEFORE UPDATE ON public.estoque_separacao_volumes
  FOR EACH ROW EXECUTE FUNCTION public.estoque_volume_no_palete();

-- Undoing or cancelling the picking of an order removes its pallets and its volumes.
CREATE OR REPLACE FUNCTION public.estoque_separacao_apagar_volumes() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.estoque_separacoes s WHERE s.orcamento_id = OLD.orcamento_id AND s.id <> OLD.id) THEN
    DELETE FROM public.estoque_separacao_paletes WHERE orcamento_id = OLD.orcamento_id;
    DELETE FROM public.estoque_separacao_volumes WHERE orcamento_id = OLD.orcamento_id;
  END IF;
  RETURN OLD;
END $$;

ALTER TABLE public.estoque_separacao_etapas DROP CONSTRAINT estoque_separacao_etapas_etapa_check;
ALTER TABLE public.estoque_separacao_etapas ADD CONSTRAINT estoque_separacao_etapas_etapa_check
  CHECK (etapa = ANY (ARRAY['pedido_escolhido','vaga_definida','coleta','conclusao','ajuste','leitura','pausa','faturamento_parcial','embalagem','etiqueta','cancelamento','paletizacao']));