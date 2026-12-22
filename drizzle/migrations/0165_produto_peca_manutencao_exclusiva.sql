CREATE OR REPLACE FUNCTION public.produtos_classificacao_manutencao()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.peca_manutencao IS TRUE THEN
    NEW.comercializavel := false;
    NEW.materia_prima := false;
    NEW.produzido := false;
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER produtos_classificacao_manutencao
BEFORE INSERT OR UPDATE ON public.produtos
FOR EACH ROW EXECUTE FUNCTION public.produtos_classificacao_manutencao();