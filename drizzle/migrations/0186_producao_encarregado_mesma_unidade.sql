CREATE OR REPLACE FUNCTION public.producao_validar_setor()
 RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public' AS $function$
BEGIN
  NEW.nome := trim(NEW.nome);
  NEW.updated_at := now();
  IF NOT EXISTS (SELECT 1 FROM public.unidades u WHERE u.id = NEW.unidade_id AND u.estabelecimento_id = NEW.estabelecimento_id) THEN
    RAISE EXCEPTION 'A unidade informada não pertence a esta empresa' USING ERRCODE = '23514';
  END IF;
  IF NEW.encarregado_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.usuarios u WHERE u.id = NEW.encarregado_id AND u.estabelecimento_id = NEW.estabelecimento_id) THEN
    RAISE EXCEPTION 'O encarregado informado não pertence a esta empresa' USING ERRCODE = '23514';
  END IF;
  IF NEW.encarregado_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.usuarios u WHERE u.id = NEW.encarregado_id AND u.unidade_id = NEW.unidade_id) THEN
    RAISE EXCEPTION 'O encarregado precisa pertencer à mesma unidade do setor' USING ERRCODE = '23514';
  END IF;
  IF TG_OP = 'UPDATE' AND NEW.unidade_id IS DISTINCT FROM OLD.unidade_id AND EXISTS (SELECT 1 FROM public.producao_maquinas m WHERE m.setor_id = NEW.id) THEN
    RAISE EXCEPTION 'Este setor tem máquinas; não é possível mudar a unidade dele' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END $function$;