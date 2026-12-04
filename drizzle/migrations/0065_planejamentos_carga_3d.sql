CREATE TABLE public.cv_cargo_plans (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 estabelecimento_id uuid NOT NULL REFERENCES public.estabelecimentos(id),
 unidade_id uuid REFERENCES public.unidades(id),
 vehicle_id uuid NOT NULL REFERENCES public.cv_vehicles(id),
 criado_por uuid NOT NULL REFERENCES public.usuarios(id),
 nome text NOT NULL CHECK (length(btrim(nome)) > 0),
 itens jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(itens) = 'array'),
 resultado jsonb,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.cv_cargo_plans TO authenticated;
GRANT ALL ON public.cv_cargo_plans TO service_role;
ALTER TABLE public.cv_cargo_plans ENABLE ROW LEVEL SECURITY;
CREATE POLICY cargo_plans_internos ON public.cv_cargo_plans TO authenticated
 USING (estabelecimento_id = public.get_auth_user_estabelecimento_id() AND public.is_usuario_interno(auth.uid()) AND public.pode_acessar_unidade(unidade_id))
 WITH CHECK (estabelecimento_id = public.get_auth_user_estabelecimento_id() AND public.is_usuario_interno(auth.uid()) AND public.pode_acessar_unidade(unidade_id));
CREATE FUNCTION public.validar_cargo_plan() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
 IF NOT EXISTS (SELECT 1 FROM public.cv_vehicles v WHERE v.id = NEW.vehicle_id AND v.estabelecimento_id = NEW.estabelecimento_id AND v.unidade_id IS NOT DISTINCT FROM NEW.unidade_id) THEN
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
$$;
CREATE TRIGGER validar_cargo_plan BEFORE INSERT OR UPDATE ON public.cv_cargo_plans FOR EACH ROW EXECUTE FUNCTION public.validar_cargo_plan();
CREATE INDEX cv_cargo_plans_empresa_data ON public.cv_cargo_plans(estabelecimento_id, updated_at DESC);