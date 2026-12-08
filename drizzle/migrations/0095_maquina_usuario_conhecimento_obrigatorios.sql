CREATE OR REPLACE FUNCTION public.producao_exigir_conhecimento_maquina()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_ids uuid[]; v_id uuid;
BEGIN
  IF TG_TABLE_NAME = 'producao_maquinas' THEN
    v_ids := ARRAY[NEW.id];
  ELSIF TG_OP = 'DELETE' THEN
    v_ids := ARRAY[OLD.maquina_id];
  ELSIF TG_OP = 'UPDATE' THEN
    v_ids := ARRAY[OLD.maquina_id, NEW.maquina_id];
  ELSE
    v_ids := ARRAY[NEW.maquina_id];
  END IF;
  FOR v_id IN SELECT DISTINCT x FROM unnest(v_ids) x ORDER BY x LOOP
    PERFORM 1 FROM public.producao_maquinas WHERE id = v_id FOR UPDATE;
    IF FOUND AND NOT EXISTS (
      SELECT 1 FROM public.producao_maquina_usuarios
      WHERE maquina_id = v_id AND usuario_id IS NOT NULL
        AND grau_conhecimento IN ('iniciante','basico','intermediario','avancado','instrutor')
    ) THEN
      RAISE EXCEPTION 'Cadastre ao menos um usuário e seu grau de conhecimento no menu Usuários e conhecimento' USING ERRCODE = '23514';
    END IF;
  END LOOP;
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION public.producao_exigir_conhecimento_maquina() FROM PUBLIC, anon, authenticated;
CREATE CONSTRAINT TRIGGER producao_maquina_exige_conhecimento
AFTER INSERT OR UPDATE ON public.producao_maquinas
DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION public.producao_exigir_conhecimento_maquina();
CREATE CONSTRAINT TRIGGER producao_vinculo_preserva_conhecimento
AFTER INSERT OR UPDATE OR DELETE ON public.producao_maquina_usuarios
DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION public.producao_exigir_conhecimento_maquina();
CREATE OR REPLACE FUNCTION public.producao_cadastrar_maquina_com_usuario(p_dados jsonb, p_usuario uuid, p_conhecimento text, p_observacoes text DEFAULT NULL)
RETURNS uuid LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE v_id uuid;
BEGIN
  IF p_usuario IS NULL OR p_conhecimento IS NULL OR p_conhecimento NOT IN ('iniciante','basico','intermediario','avancado','instrutor') THEN
    RAISE EXCEPTION 'Selecione o usuário e seu grau de conhecimento' USING ERRCODE = '23514';
  END IF;
  IF NULLIF(trim(p_dados->>'nome'),'') IS NULL THEN
    RAISE EXCEPTION 'Informe o nome da máquina' USING ERRCODE = '23514';
  END IF;
  INSERT INTO public.producao_maquinas (nome, estabelecimento_id, unidade_id, fabricante, modelo, observacoes, ativo, em_manutencao)
  VALUES (trim(p_dados->>'nome'), (p_dados->>'estabelecimento_id')::uuid, (p_dados->>'unidade_id')::uuid, p_dados->>'fabricante', p_dados->>'modelo', p_dados->>'observacoes', COALESCE((p_dados->>'ativo')::boolean,true), COALESCE((p_dados->>'em_manutencao')::boolean,false)) RETURNING id INTO v_id;
  INSERT INTO public.producao_maquina_usuarios (maquina_id, usuario_id, grau_conhecimento, observacoes)
  VALUES (v_id, p_usuario, p_conhecimento, p_observacoes);
  RETURN v_id;
END;
$$;
REVOKE ALL ON FUNCTION public.producao_cadastrar_maquina_com_usuario(jsonb, uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.producao_cadastrar_maquina_com_usuario(jsonb, uuid, text, text) TO authenticated, service_role;