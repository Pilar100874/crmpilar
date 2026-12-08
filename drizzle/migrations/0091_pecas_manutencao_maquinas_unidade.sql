ALTER TABLE public.produtos ADD COLUMN IF NOT EXISTS peca_manutencao boolean NOT NULL DEFAULT false;
ALTER TABLE public.producao_maquinas ADD COLUMN IF NOT EXISTS unidade_id uuid REFERENCES public.unidades(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_producao_maquinas_unidade ON public.producao_maquinas (unidade_id);

CREATE TABLE public.producao_maquina_pecas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  estabelecimento_id uuid NOT NULL REFERENCES public.estabelecimentos(id) ON DELETE CASCADE,
  maquina_id uuid NOT NULL REFERENCES public.producao_maquinas(id) ON DELETE CASCADE,
  produto_id uuid NOT NULL REFERENCES public.produtos(id) ON DELETE CASCADE,
  quantidade numeric(14,4) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT producao_maquina_pecas_unica UNIQUE (maquina_id, produto_id),
  CONSTRAINT producao_maquina_pecas_quantidade_positiva CHECK (quantidade > 0)
);
CREATE INDEX idx_producao_maquina_pecas_produto ON public.producao_maquina_pecas (produto_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.producao_maquina_pecas TO authenticated;
GRANT ALL ON public.producao_maquina_pecas TO service_role;
ALTER TABLE public.producao_maquina_pecas ENABLE ROW LEVEL SECURITY;
CREATE POLICY maquina_pecas_empresa ON public.producao_maquina_pecas FOR ALL TO authenticated
  USING (estabelecimento_id = public.get_auth_user_estabelecimento_id())
  WITH CHECK (estabelecimento_id = public.get_auth_user_estabelecimento_id());

-- Unidade da máquina precisa ser da mesma empresa.
CREATE OR REPLACE FUNCTION public.producao_validar_unidade_maquina() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.unidade_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.unidades u WHERE u.id = NEW.unidade_id AND u.estabelecimento_id = NEW.estabelecimento_id
  ) THEN
    RAISE EXCEPTION 'A unidade informada não pertence a esta empresa';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER producao_validar_unidade_maquina BEFORE INSERT OR UPDATE OF unidade_id, estabelecimento_id
  ON public.producao_maquinas FOR EACH ROW EXECUTE FUNCTION public.producao_validar_unidade_maquina();

-- Peça precisa ser um produto marcado como peça de manutenção, da mesma empresa da máquina.
CREATE OR REPLACE FUNCTION public.producao_validar_peca_maquina() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.producao_maquinas m WHERE m.id = NEW.maquina_id AND m.estabelecimento_id = NEW.estabelecimento_id) THEN
    RAISE EXCEPTION 'Máquina inválida ou de outra empresa';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.produtos p WHERE p.id = NEW.produto_id AND p.estabelecimento_id = NEW.estabelecimento_id AND p.peca_manutencao) THEN
    RAISE EXCEPTION 'O produto precisa estar marcado como Peça para manutenção';
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END $$;
CREATE TRIGGER producao_validar_peca_maquina BEFORE INSERT OR UPDATE
  ON public.producao_maquina_pecas FOR EACH ROW EXECUTE FUNCTION public.producao_validar_peca_maquina();

-- Recalcula o mínimo da peça: total = soma de todas as máquinas; por unidade = soma das máquinas da unidade.
CREATE OR REPLACE FUNCTION public.producao_recalcular_minimo_peca(p_produto uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_estab uuid; v_peca boolean; v_total numeric;
BEGIN
  SELECT estabelecimento_id, peca_manutencao INTO v_estab, v_peca FROM public.produtos WHERE id = p_produto;
  IF NOT FOUND OR NOT v_peca THEN RETURN; END IF;

  SELECT COALESCE(SUM(quantidade), 0) INTO v_total FROM public.producao_maquina_pecas WHERE produto_id = p_produto;
  UPDATE public.produtos SET estoque_minimo = v_total WHERE id = p_produto AND estoque_minimo IS DISTINCT FROM v_total;

  INSERT INTO public.estoque_saldos_unidade (estabelecimento_id, produto_id, unidade_id, saldo, estoque_minimo)
  SELECT v_estab, p_produto, m.unidade_id, 0, SUM(pc.quantidade)
  FROM public.producao_maquina_pecas pc
  JOIN public.producao_maquinas m ON m.id = pc.maquina_id
  WHERE pc.produto_id = p_produto AND m.unidade_id IS NOT NULL
  GROUP BY m.unidade_id
  ON CONFLICT (produto_id, unidade_id) DO UPDATE SET estoque_minimo = EXCLUDED.estoque_minimo, updated_at = now()
  WHERE public.estoque_saldos_unidade.estoque_minimo IS DISTINCT FROM EXCLUDED.estoque_minimo;

  UPDATE public.estoque_saldos_unidade s SET estoque_minimo = 0, updated_at = now()
  WHERE s.produto_id = p_produto AND s.estoque_minimo <> 0
    AND NOT EXISTS (
      SELECT 1 FROM public.producao_maquina_pecas pc JOIN public.producao_maquinas m ON m.id = pc.maquina_id
      WHERE pc.produto_id = p_produto AND m.unidade_id = s.unidade_id);
END $$;
REVOKE ALL ON FUNCTION public.producao_recalcular_minimo_peca(uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.producao_pecas_apos_mudanca() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP <> 'INSERT' THEN PERFORM public.producao_recalcular_minimo_peca(OLD.produto_id); END IF;
  IF TG_OP <> 'DELETE' AND (TG_OP = 'INSERT' OR NEW.produto_id IS DISTINCT FROM OLD.produto_id OR NEW.quantidade IS DISTINCT FROM OLD.quantidade OR NEW.maquina_id IS DISTINCT FROM OLD.maquina_id) THEN
    PERFORM public.producao_recalcular_minimo_peca(NEW.produto_id);
  END IF;
  RETURN NULL;
END $$;
CREATE TRIGGER producao_pecas_apos_mudanca AFTER INSERT OR UPDATE OR DELETE
  ON public.producao_maquina_pecas FOR EACH ROW EXECUTE FUNCTION public.producao_pecas_apos_mudanca();

CREATE OR REPLACE FUNCTION public.producao_maquina_unidade_apos_mudanca() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r record;
BEGIN
  FOR r IN SELECT DISTINCT produto_id FROM public.producao_maquina_pecas WHERE maquina_id = NEW.id LOOP
    PERFORM public.producao_recalcular_minimo_peca(r.produto_id);
  END LOOP;
  RETURN NULL;
END $$;
CREATE TRIGGER producao_maquina_unidade_apos_mudanca AFTER UPDATE OF unidade_id
  ON public.producao_maquinas FOR EACH ROW WHEN (OLD.unidade_id IS DISTINCT FROM NEW.unidade_id)
  EXECUTE FUNCTION public.producao_maquina_unidade_apos_mudanca();

-- No produto: o mínimo de uma peça nunca é digitado, e a marcação não sai enquanto houver máquina relacionada.
CREATE OR REPLACE FUNCTION public.produtos_minimo_peca_manutencao() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND OLD.peca_manutencao AND NOT NEW.peca_manutencao
     AND EXISTS (SELECT 1 FROM public.producao_maquina_pecas WHERE produto_id = NEW.id) THEN
    RAISE EXCEPTION 'Remova esta peça das máquinas antes de desmarcar Peça para manutenção';
  END IF;
  IF NEW.peca_manutencao THEN
    NEW.estoque_minimo := (SELECT COALESCE(SUM(quantidade), 0) FROM public.producao_maquina_pecas WHERE produto_id = NEW.id);
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER produtos_minimo_peca_manutencao BEFORE INSERT OR UPDATE
  ON public.produtos FOR EACH ROW EXECUTE FUNCTION public.produtos_minimo_peca_manutencao();

CREATE OR REPLACE FUNCTION public.produtos_peca_apos_marcar() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM public.producao_recalcular_minimo_peca(NEW.id);
  RETURN NULL;
END $$;
CREATE TRIGGER produtos_peca_apos_marcar AFTER UPDATE OF peca_manutencao
  ON public.produtos FOR EACH ROW WHEN (NEW.peca_manutencao AND NOT OLD.peca_manutencao)
  EXECUTE FUNCTION public.produtos_peca_apos_marcar();

REVOKE ALL ON FUNCTION public.producao_pecas_apos_mudanca() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.producao_maquina_unidade_apos_mudanca() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.produtos_minimo_peca_manutencao() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.produtos_peca_apos_marcar() FROM PUBLIC, anon, authenticated;