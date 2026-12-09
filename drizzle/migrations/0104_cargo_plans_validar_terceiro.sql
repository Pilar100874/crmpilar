CREATE OR REPLACE FUNCTION public.validar_cargo_plan()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN
 -- Veículo de terceiros: sem veículo da frota para conferir (a constraint cv_cargo_plans_veiculo_check exige os dados do caminhão).
 IF NEW.vehicle_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.cv_vehicles v WHERE v.id = NEW.vehicle_id AND v.estabelecimento_id = NEW.estabelecimento_id AND v.unidade_id IS NOT DISTINCT FROM NEW.unidade_id) THEN
  RAISE EXCEPTION 'Veículo e unidade não pertencem ao planejamento';
 END IF;
 IF TG_OP = 'INSERT' THEN
  IF auth.uid() IS NOT NULL AND NEW.criado_por IS DISTINCT FROM public.get_current_usuario_id_safe() THEN
   RAISE EXCEPTION 'Responsável inválido';
  END IF;
 ELSIF NEW.criado_por IS DISTINCT FROM OLD.criado_por OR NEW.estabelecimento_id IS DISTINCT FROM OLD.estabelecimento_id THEN
  RAISE EXCEPTION 'Não é permitido alterar a empresa ou o criador';
 END IF;
 NEW.updated_at = now();
 RETURN NEW;
END;
$function$;