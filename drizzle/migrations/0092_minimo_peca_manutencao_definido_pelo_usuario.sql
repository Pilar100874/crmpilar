-- A quantidade por máquina é apenas o ideal; o mínimo do produto é definido pelo usuário (com um botão que soma o ideal como sugestão).
CREATE OR REPLACE FUNCTION public.producao_recalcular_minimo_peca(p_produto uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  RETURN; -- DEPRECATED: o mínimo não é mais recalculado automaticamente.
END $$;
COMMENT ON FUNCTION public.producao_recalcular_minimo_peca(uuid) IS 'DEPRECATED: o mínimo da peça é definido pelo usuário; a soma das máquinas é só sugestão na tela.';

CREATE OR REPLACE FUNCTION public.produtos_minimo_peca_manutencao() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND OLD.peca_manutencao AND NOT NEW.peca_manutencao
     AND EXISTS (SELECT 1 FROM public.producao_maquina_pecas WHERE produto_id = NEW.id) THEN
    RAISE EXCEPTION 'Remova esta peça das máquinas antes de desmarcar Peça para manutenção';
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.producao_recalcular_minimo_peca(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.produtos_minimo_peca_manutencao() FROM PUBLIC, anon, authenticated;