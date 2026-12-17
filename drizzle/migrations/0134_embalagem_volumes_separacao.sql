CREATE TABLE public.estoque_embalagens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  estabelecimento_id uuid NOT NULL REFERENCES public.estabelecimentos(id) ON DELETE CASCADE,
  nome text NOT NULL CHECK (char_length(btrim(nome)) BETWEEN 1 AND 60),
  comprimento_cm numeric NOT NULL CHECK (comprimento_cm > 0 AND comprimento_cm <= 1000),
  largura_cm numeric NOT NULL CHECK (largura_cm > 0 AND largura_cm <= 1000),
  altura_cm numeric NOT NULL CHECK (altura_cm > 0 AND altura_cm <= 1000),
  peso_kg numeric NOT NULL DEFAULT 0 CHECK (peso_kg >= 0 AND peso_kg <= 1000),
  ativo boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX estoque_embalagens_nome_unico ON public.estoque_embalagens (estabelecimento_id, lower(btrim(nome)));
GRANT SELECT, INSERT, UPDATE, DELETE ON public.estoque_embalagens TO authenticated;
GRANT ALL ON public.estoque_embalagens TO service_role;
ALTER TABLE public.estoque_embalagens ENABLE ROW LEVEL SECURITY;
CREATE POLICY estoque_embalagens_internos ON public.estoque_embalagens FOR ALL TO authenticated
  USING ((SELECT public.is_usuario_interno((SELECT auth.uid()))) AND estabelecimento_id = (SELECT public.get_auth_user_estabelecimento_id()))
  WITH CHECK ((SELECT public.is_usuario_interno((SELECT auth.uid()))) AND estabelecimento_id = (SELECT public.get_auth_user_estabelecimento_id()));

CREATE TABLE public.estoque_separacao_volumes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  estabelecimento_id uuid NOT NULL REFERENCES public.estabelecimentos(id) ON DELETE CASCADE,
  orcamento_id uuid NOT NULL REFERENCES public.orcamentos(id) ON DELETE CASCADE,
  numero integer NOT NULL CHECK (numero BETWEEN 1 AND 500),
  embalagem_id uuid REFERENCES public.estoque_embalagens(id) ON DELETE SET NULL,
  embalagem_nome text CHECK (embalagem_nome IS NULL OR char_length(embalagem_nome) <= 60),
  peso_kg numeric CHECK (peso_kg IS NULL OR (peso_kg >= 0 AND peso_kg <= 100000)),
  criado_por uuid,
  fechado_por uuid,
  fechado_em timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (orcamento_id, numero)
);
CREATE INDEX estoque_separacao_volumes_estab_idx ON public.estoque_separacao_volumes (estabelecimento_id);
CREATE INDEX estoque_separacao_volumes_embalagem_idx ON public.estoque_separacao_volumes (embalagem_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.estoque_separacao_volumes TO authenticated;
GRANT ALL ON public.estoque_separacao_volumes TO service_role;
ALTER TABLE public.estoque_separacao_volumes ENABLE ROW LEVEL SECURITY;
CREATE POLICY estoque_separacao_volumes_internos ON public.estoque_separacao_volumes FOR ALL TO authenticated
  USING ((SELECT public.is_usuario_interno((SELECT auth.uid()))) AND estabelecimento_id = (SELECT public.get_auth_user_estabelecimento_id()))
  WITH CHECK ((SELECT public.is_usuario_interno((SELECT auth.uid()))) AND estabelecimento_id = (SELECT public.get_auth_user_estabelecimento_id()));

CREATE TABLE public.estoque_separacao_volume_itens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  estabelecimento_id uuid NOT NULL REFERENCES public.estabelecimentos(id) ON DELETE CASCADE,
  volume_id uuid NOT NULL REFERENCES public.estoque_separacao_volumes(id) ON DELETE CASCADE,
  produto_id uuid NOT NULL REFERENCES public.produtos(id) ON DELETE CASCADE,
  quantidade numeric NOT NULL CHECK (quantidade > 0),
  lido boolean NOT NULL DEFAULT false,
  conferido_por uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (volume_id, produto_id)
);
CREATE INDEX estoque_separacao_volume_itens_estab_idx ON public.estoque_separacao_volume_itens (estabelecimento_id);
CREATE INDEX estoque_separacao_volume_itens_produto_idx ON public.estoque_separacao_volume_itens (produto_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.estoque_separacao_volume_itens TO authenticated;
GRANT ALL ON public.estoque_separacao_volume_itens TO service_role;
ALTER TABLE public.estoque_separacao_volume_itens ENABLE ROW LEVEL SECURITY;
CREATE POLICY estoque_separacao_volume_itens_internos ON public.estoque_separacao_volume_itens FOR ALL TO authenticated
  USING ((SELECT public.is_usuario_interno((SELECT auth.uid()))) AND estabelecimento_id = (SELECT public.get_auth_user_estabelecimento_id()))
  WITH CHECK ((SELECT public.is_usuario_interno((SELECT auth.uid()))) AND estabelecimento_id = (SELECT public.get_auth_user_estabelecimento_id()));

-- A volume belongs to an order that has picked material; closing needs content and records who closed it.
CREATE OR REPLACE FUNCTION public.estoque_volume_validar() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_usuario uuid := public.get_current_usuario_id_safe();
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NOT EXISTS (SELECT 1 FROM public.orcamentos o WHERE o.id = NEW.orcamento_id AND o.estabelecimento_id = NEW.estabelecimento_id) THEN
      RAISE EXCEPTION 'Pedido não encontrado para montar o volume';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.estoque_separacoes s JOIN public.estoque_separacao_coletas c ON c.separacao_id = s.id WHERE s.orcamento_id = NEW.orcamento_id) THEN
      RAISE EXCEPTION 'Este pedido ainda não tem material separado para embalar';
    END IF;
    NEW.criado_por := v_usuario; NEW.fechado_em := NULL; NEW.fechado_por := NULL;
    RETURN NEW;
  END IF;
  IF NEW.orcamento_id <> OLD.orcamento_id OR NEW.estabelecimento_id <> OLD.estabelecimento_id OR NEW.numero <> OLD.numero THEN
    RAISE EXCEPTION 'O pedido e o número do volume não podem ser alterados';
  END IF;
  NEW.criado_por := OLD.criado_por;
  IF NEW.fechado_em IS NOT NULL AND OLD.fechado_em IS NULL THEN
    IF NOT EXISTS (SELECT 1 FROM public.estoque_separacao_volume_itens i WHERE i.volume_id = NEW.id) THEN
      RAISE EXCEPTION 'Coloque pelo menos um item no volume antes de fechar';
    END IF;
    NEW.fechado_em := now(); NEW.fechado_por := v_usuario;
  ELSIF NEW.fechado_em IS NULL THEN
    NEW.fechado_por := NULL;
  ELSE
    NEW.fechado_em := OLD.fechado_em; NEW.fechado_por := OLD.fechado_por;
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.estoque_volume_validar() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER estoque_volume_validar BEFORE INSERT OR UPDATE ON public.estoque_separacao_volumes
  FOR EACH ROW EXECUTE FUNCTION public.estoque_volume_validar();

-- An item only enters an open volume, never beyond what was picked for the order, and a product that requires reading must have been read.
CREATE OR REPLACE FUNCTION public.estoque_volume_item_validar() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v record; v_coletado numeric; v_embalado numeric;
BEGIN
  IF TG_OP = 'DELETE' THEN
    SELECT * INTO v FROM public.estoque_separacao_volumes WHERE id = OLD.volume_id;
    -- When the volume itself is being removed the row is already gone and its items follow.
    IF FOUND AND v.fechado_em IS NOT NULL THEN RAISE EXCEPTION 'Volume fechado: reabra o volume para alterar os itens'; END IF;
    RETURN OLD;
  END IF;
  SELECT * INTO v FROM public.estoque_separacao_volumes WHERE id = NEW.volume_id FOR UPDATE;
  IF NOT FOUND OR v.estabelecimento_id <> NEW.estabelecimento_id THEN RAISE EXCEPTION 'Volume não encontrado'; END IF;
  IF v.fechado_em IS NOT NULL THEN RAISE EXCEPTION 'Volume fechado: reabra o volume para alterar os itens'; END IF;
  IF TG_OP = 'UPDATE' AND (NEW.volume_id <> OLD.volume_id OR NEW.produto_id <> OLD.produto_id) THEN
    RAISE EXCEPTION 'O volume e o produto do item não podem ser alterados';
  END IF;
  IF NOT NEW.lido AND EXISTS (SELECT 1 FROM public.produtos p WHERE p.id = NEW.produto_id AND p.exige_leitura_separacao) THEN
    RAISE EXCEPTION 'Este produto só pode ser embalado depois da leitura do código dele (QR ou código de barras)';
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
REVOKE ALL ON FUNCTION public.estoque_volume_item_validar() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER estoque_volume_item_validar BEFORE INSERT OR UPDATE OR DELETE ON public.estoque_separacao_volume_itens
  FOR EACH ROW EXECUTE FUNCTION public.estoque_volume_item_validar();

-- Undoing the picking of an order removes the volumes packed from it.
CREATE OR REPLACE FUNCTION public.estoque_separacao_apagar_volumes() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.estoque_separacoes s WHERE s.orcamento_id = OLD.orcamento_id AND s.id <> OLD.id) THEN
    DELETE FROM public.estoque_separacao_volumes WHERE orcamento_id = OLD.orcamento_id;
  END IF;
  RETURN OLD;
END $$;
REVOKE ALL ON FUNCTION public.estoque_separacao_apagar_volumes() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER estoque_separacao_apagar_volumes AFTER DELETE ON public.estoque_separacoes
  FOR EACH ROW EXECUTE FUNCTION public.estoque_separacao_apagar_volumes();

ALTER TABLE public.estoque_separacao_etapas DROP CONSTRAINT estoque_separacao_etapas_etapa_check;
ALTER TABLE public.estoque_separacao_etapas ADD CONSTRAINT estoque_separacao_etapas_etapa_check
  CHECK (etapa = ANY (ARRAY['pedido_escolhido','vaga_definida','coleta','conclusao','ajuste','leitura','pausa','faturamento_parcial','embalagem','etiqueta']));