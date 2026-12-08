ALTER TABLE public.producao_maquinas ALTER COLUMN codigo SET DEFAULT '';

CREATE OR REPLACE FUNCTION public.producao_maquina_codigo_automatico() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_n integer;
BEGIN
  IF NEW.codigo IS NOT NULL AND btrim(NEW.codigo) <> '' THEN RETURN NEW; END IF;
  -- Serializa a geração por empresa para dois cadastros simultâneos não receberem o mesmo número.
  PERFORM pg_advisory_xact_lock(hashtext('producao_maquina_codigo'), hashtext(NEW.estabelecimento_id::text));
  SELECT COALESCE(MAX(substring(codigo from '^MAQ-(\d+)$')::integer), 0) + 1 INTO v_n
  FROM public.producao_maquinas WHERE estabelecimento_id = NEW.estabelecimento_id AND codigo ~ '^MAQ-\d{1,9}$';
  NEW.codigo := 'MAQ-' || lpad(v_n::text, 4, '0');
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.producao_maquina_codigo_automatico() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER producao_maquina_codigo_automatico BEFORE INSERT ON public.producao_maquinas
  FOR EACH ROW EXECUTE FUNCTION public.producao_maquina_codigo_automatico();