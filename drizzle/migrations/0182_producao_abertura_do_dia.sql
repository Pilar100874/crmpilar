ALTER TABLE public.producao_dias_aprovados
  ADD COLUMN IF NOT EXISTS conferido_em timestamptz,
  ADD COLUMN IF NOT EXISTS conferido_por uuid REFERENCES public.usuarios(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS producao_dias_aprovados_conferido_por_idx ON public.producao_dias_aprovados (conferido_por);
COMMENT ON COLUMN public.producao_dias_aprovados.conferido_em IS 'When the supervisor finished the daily opening (absences, stopped machines, teams, idle time); automatic releases require it.';

CREATE OR REPLACE FUNCTION public.producao_dia_exige_abertura()
RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public' AS $$
BEGIN
  IF NEW.automatico AND NEW.conferido_em IS NULL THEN
    RAISE EXCEPTION 'A produção do dia só é liberada depois da abertura do dia feita pelo encarregado.' USING ERRCODE = 'check_violation';
  END IF;
  IF NEW.conferido_em IS NOT NULL AND (TG_OP = 'INSERT' OR NEW.conferido_em IS DISTINCT FROM OLD.conferido_em) THEN
    NEW.conferido_em := now();
    NEW.conferido_por := COALESCE(public.get_current_usuario_id_safe(), NEW.conferido_por);
  ELSIF TG_OP = 'UPDATE' THEN
    NEW.conferido_por := OLD.conferido_por;
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS producao_dia_exige_abertura ON public.producao_dias_aprovados;
CREATE TRIGGER producao_dia_exige_abertura BEFORE INSERT OR UPDATE ON public.producao_dias_aprovados
  FOR EACH ROW EXECUTE FUNCTION public.producao_dia_exige_abertura();