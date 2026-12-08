CREATE OR REPLACE FUNCTION public.producao_validar_unidade_maquina() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.unidade_id IS NULL AND (TG_OP = 'INSERT' OR OLD.unidade_id IS NOT NULL) THEN
    RAISE EXCEPTION 'Informe a unidade da empresa da máquina';
  END IF;
  IF NEW.unidade_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.unidades u WHERE u.id = NEW.unidade_id AND u.estabelecimento_id = NEW.estabelecimento_id
  ) THEN
    RAISE EXCEPTION 'A unidade informada não pertence a esta empresa';
  END IF;
  RETURN NEW;
END $$;