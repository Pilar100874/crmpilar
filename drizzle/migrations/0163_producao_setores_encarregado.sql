CREATE TABLE public.producao_setores (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  estabelecimento_id uuid NOT NULL REFERENCES public.estabelecimentos(id) ON DELETE CASCADE,
  unidade_id uuid NOT NULL REFERENCES public.unidades(id) ON DELETE RESTRICT,
  nome text NOT NULL CHECK (length(trim(nome)) > 0),
  encarregado_id uuid REFERENCES public.usuarios(id) ON DELETE SET NULL,
  ativo boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX producao_setores_nome_unidade_idx ON public.producao_setores (unidade_id, lower(trim(nome)));
CREATE INDEX producao_setores_empresa_idx ON public.producao_setores (estabelecimento_id);
CREATE INDEX producao_setores_encarregado_idx ON public.producao_setores (encarregado_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.producao_setores TO authenticated;
GRANT ALL ON public.producao_setores TO service_role;
ALTER TABLE public.producao_setores ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Internos gerenciam producao_setores" ON public.producao_setores FOR ALL TO authenticated
  USING ((SELECT public.is_usuario_interno((SELECT auth.uid()))) AND estabelecimento_id = (SELECT public.get_auth_user_estabelecimento_id()))
  WITH CHECK ((SELECT public.is_usuario_interno((SELECT auth.uid()))) AND estabelecimento_id = (SELECT public.get_auth_user_estabelecimento_id()));

ALTER TABLE public.producao_maquinas ADD COLUMN setor_id uuid REFERENCES public.producao_setores(id) ON DELETE RESTRICT;
CREATE INDEX producao_maquinas_setor_idx ON public.producao_maquinas (setor_id);
COMMENT ON COLUMN public.producao_maquinas.setor IS 'DEPRECATED: replaced by setor_id (producao_setores)';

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
  IF TG_OP = 'UPDATE' AND NEW.unidade_id IS DISTINCT FROM OLD.unidade_id AND EXISTS (SELECT 1 FROM public.producao_maquinas m WHERE m.setor_id = NEW.id) THEN
    RAISE EXCEPTION 'Este setor tem máquinas; não é possível mudar a unidade dele' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END $function$;
CREATE TRIGGER producao_validar_setor BEFORE INSERT OR UPDATE ON public.producao_setores FOR EACH ROW EXECUTE FUNCTION public.producao_validar_setor();

CREATE OR REPLACE FUNCTION public.producao_validar_setor_maquina()
 RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public' AS $function$
BEGIN
  IF NEW.setor_id IS NULL THEN
    IF TG_OP = 'INSERT' OR OLD.setor_id IS NOT NULL THEN
      RAISE EXCEPTION 'Informe o setor da máquina' USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.producao_setores s WHERE s.id = NEW.setor_id AND s.estabelecimento_id = NEW.estabelecimento_id AND s.unidade_id = NEW.unidade_id) THEN
    RAISE EXCEPTION 'O setor precisa ser da mesma unidade da máquina' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END $function$;
CREATE TRIGGER producao_validar_setor_maquina BEFORE INSERT OR UPDATE OF setor_id, unidade_id, estabelecimento_id ON public.producao_maquinas FOR EACH ROW EXECUTE FUNCTION public.producao_validar_setor_maquina();

CREATE OR REPLACE FUNCTION public.producao_cadastrar_maquina_com_usuario(p_dados jsonb, p_usuario uuid, p_conhecimento text, p_observacoes text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE v_id uuid;
BEGIN
  IF p_usuario IS NULL OR p_conhecimento IS NULL OR p_conhecimento NOT IN ('iniciante','basico','intermediario','avancado','instrutor') THEN
    RAISE EXCEPTION 'Selecione o usuário e seu grau de conhecimento' USING ERRCODE = '23514';
  END IF;
  IF NULLIF(trim(p_dados->>'nome'),'') IS NULL THEN
    RAISE EXCEPTION 'Informe o nome da máquina' USING ERRCODE = '23514';
  END IF;
  INSERT INTO public.producao_maquinas (nome, estabelecimento_id, unidade_id, setor_id, fabricante, modelo, observacoes, ativo, em_manutencao)
  VALUES (trim(p_dados->>'nome'), (p_dados->>'estabelecimento_id')::uuid, (p_dados->>'unidade_id')::uuid, NULLIF(p_dados->>'setor_id','')::uuid, p_dados->>'fabricante', p_dados->>'modelo', p_dados->>'observacoes', COALESCE((p_dados->>'ativo')::boolean,true), COALESCE((p_dados->>'em_manutencao')::boolean,false)) RETURNING id INTO v_id;
  INSERT INTO public.producao_maquina_usuarios (maquina_id, usuario_id, grau_conhecimento, observacoes)
  VALUES (v_id, p_usuario, p_conhecimento, p_observacoes);
  RETURN v_id;
END;
$function$;