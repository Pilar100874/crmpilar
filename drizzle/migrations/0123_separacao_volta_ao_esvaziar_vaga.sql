CREATE OR REPLACE FUNCTION public.estoque_separacao_voltar_ao_esvaziar()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.localizacao_id = OLD.localizacao_id THEN
    RETURN NULL;
  END IF;
  -- The slot still holds material: the order stays separated.
  IF EXISTS (SELECT 1 FROM public.estoque_produto_localizacoes WHERE localizacao_id = OLD.localizacao_id) THEN
    RETURN NULL;
  END IF;
  -- Emptied picking slot: the order goes back to picking (finished orders keep their record).
  DELETE FROM public.estoque_separacoes s
  USING public.orcamentos o
  WHERE s.vaga_id = OLD.localizacao_id
    AND o.id = s.orcamento_id
    AND o.etapa IN ('pedido', 'a_faturar');
  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.estoque_separacao_voltar_ao_esvaziar() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS estoque_separacao_voltar_ao_esvaziar ON public.estoque_produto_localizacoes;
CREATE TRIGGER estoque_separacao_voltar_ao_esvaziar
AFTER DELETE OR UPDATE OF localizacao_id ON public.estoque_produto_localizacoes
FOR EACH ROW EXECUTE FUNCTION public.estoque_separacao_voltar_ao_esvaziar();