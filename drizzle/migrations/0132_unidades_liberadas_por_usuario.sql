CREATE TABLE public.usuario_unidades_liberadas (
  usuario_id uuid NOT NULL REFERENCES public.usuarios(id) ON DELETE CASCADE,
  unidade_id uuid NOT NULL REFERENCES public.unidades(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (usuario_id, unidade_id)
);
CREATE INDEX usuario_unidades_liberadas_unidade_idx ON public.usuario_unidades_liberadas (unidade_id);

GRANT SELECT, INSERT, DELETE ON public.usuario_unidades_liberadas TO authenticated;
GRANT ALL ON public.usuario_unidades_liberadas TO service_role;
ALTER TABLE public.usuario_unidades_liberadas ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Ver unidades liberadas da empresa" ON public.usuario_unidades_liberadas
  FOR SELECT TO authenticated
  USING (unidade_id IN (SELECT un.id FROM public.unidades un WHERE un.estabelecimento_id = (SELECT public.get_auth_user_estabelecimento_id())));

CREATE POLICY "Administradores liberam unidades" ON public.usuario_unidades_liberadas
  FOR INSERT TO authenticated
  WITH CHECK (
    (SELECT public.estoque_ve_todos_setores())
    AND unidade_id IN (SELECT un.id FROM public.unidades un WHERE un.estabelecimento_id = (SELECT public.get_auth_user_estabelecimento_id()))
    AND usuario_id IN (SELECT u.id FROM public.usuarios u WHERE u.estabelecimento_id = (SELECT public.get_auth_user_estabelecimento_id()))
  );

CREATE POLICY "Administradores retiram unidades" ON public.usuario_unidades_liberadas
  FOR DELETE TO authenticated
  USING (
    (SELECT public.estoque_ve_todos_setores())
    AND unidade_id IN (SELECT un.id FROM public.unidades un WHERE un.estabelecimento_id = (SELECT public.get_auth_user_estabelecimento_id()))
  );

CREATE OR REPLACE FUNCTION public.minhas_unidades_disponiveis()
RETURNS TABLE(id uuid, nome text, atual boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  WITH eu AS (
    SELECT u.id, u.estabelecimento_id, u.unidade_id FROM public.usuarios u WHERE u.auth_user_id = auth.uid() LIMIT 1
  )
  SELECT un.id, un.nome::text, un.id = eu.unidade_id
  FROM eu JOIN public.unidades un ON un.estabelecimento_id = eu.estabelecimento_id
  WHERE auth.uid() IS NOT NULL AND (
    public.estoque_ve_todos_setores()
    OR un.id = eu.unidade_id
    OR EXISTS (SELECT 1 FROM public.usuario_unidades_liberadas l WHERE l.usuario_id = eu.id AND l.unidade_id = un.id)
  )
  ORDER BY un.nome
$$;
REVOKE ALL ON FUNCTION public.minhas_unidades_disponiveis() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.minhas_unidades_disponiveis() TO authenticated;

CREATE OR REPLACE FUNCTION public.selecionar_minha_unidade(p_unidade uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_id uuid; v_estab uuid;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Não autenticado'; END IF;
  SELECT u.id, u.estabelecimento_id INTO v_id, v_estab FROM public.usuarios u WHERE u.auth_user_id = auth.uid() LIMIT 1;
  IF v_id IS NULL THEN RAISE EXCEPTION 'Seu usuário não tem cadastro interno para escolher a unidade'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.unidades un WHERE un.id = p_unidade AND un.estabelecimento_id = v_estab) THEN
    RAISE EXCEPTION 'Esta unidade não pertence à sua empresa';
  END IF;
  IF NOT public.estoque_ve_todos_setores()
     AND NOT EXISTS (SELECT 1 FROM public.usuario_unidades_liberadas l WHERE l.usuario_id = v_id AND l.unidade_id = p_unidade) THEN
    RAISE EXCEPTION 'Esta unidade não está liberada no seu cadastro. Peça ao administrador.';
  END IF;
  UPDATE public.usuarios SET unidade_id = p_unidade WHERE id = v_id;
  RETURN p_unidade;
END $$;

DROP POLICY "Internos gerenciam depositos da sua unidade" ON public.estoque_depositos;
CREATE POLICY "Internos gerenciam depositos da sua unidade" ON public.estoque_depositos
  FOR ALL TO authenticated
  USING (
    (SELECT public.is_usuario_interno((SELECT auth.uid())))
    AND estabelecimento_id = (SELECT public.get_auth_user_estabelecimento_id())
    AND public.estoque_setor_visivel(unidade_id)
  )
  WITH CHECK (
    (SELECT public.is_usuario_interno((SELECT auth.uid())))
    AND estabelecimento_id = (SELECT public.get_auth_user_estabelecimento_id())
    AND public.estoque_setor_visivel(unidade_id)
    AND EXISTS (SELECT 1 FROM public.unidades u WHERE u.id = unidade_id AND u.estabelecimento_id = estoque_depositos.estabelecimento_id)
  );