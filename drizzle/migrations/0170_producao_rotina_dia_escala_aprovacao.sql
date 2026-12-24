CREATE TABLE public.producao_escala_dia (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  estabelecimento_id uuid NOT NULL DEFAULT public.get_auth_user_estabelecimento_id() REFERENCES public.estabelecimentos(id) ON DELETE CASCADE,
  data date NOT NULL,
  maquina_id uuid NOT NULL REFERENCES public.producao_maquinas(id) ON DELETE CASCADE,
  funcionario_id uuid NOT NULL REFERENCES public.usuarios(id) ON DELETE CASCADE,
  papel text NOT NULL DEFAULT 'operador' CHECK (papel IN ('operador', 'extra')),
  registrado_por uuid DEFAULT public.get_current_usuario_id_safe() REFERENCES public.usuarios(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (funcionario_id, data)
);
CREATE INDEX producao_escala_dia_empresa_idx ON public.producao_escala_dia (estabelecimento_id, data);
CREATE INDEX producao_escala_dia_maquina_idx ON public.producao_escala_dia (maquina_id);
CREATE INDEX producao_escala_dia_registrado_idx ON public.producao_escala_dia (registrado_por);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.producao_escala_dia TO authenticated;
GRANT ALL ON public.producao_escala_dia TO service_role;
ALTER TABLE public.producao_escala_dia ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Internos gerenciam producao_escala_dia" ON public.producao_escala_dia FOR ALL TO authenticated
  USING ((SELECT public.is_usuario_interno((SELECT auth.uid()))) AND estabelecimento_id = (SELECT public.get_auth_user_estabelecimento_id()))
  WITH CHECK ((SELECT public.is_usuario_interno((SELECT auth.uid()))) AND estabelecimento_id = (SELECT public.get_auth_user_estabelecimento_id()));
CREATE TRIGGER producao_escala_dia_vinculos BEFORE INSERT OR UPDATE ON public.producao_escala_dia FOR EACH ROW EXECUTE FUNCTION public.producao_validar_vinculos();

CREATE TABLE public.producao_dias_aprovados (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  estabelecimento_id uuid NOT NULL DEFAULT public.get_auth_user_estabelecimento_id() REFERENCES public.estabelecimentos(id) ON DELETE CASCADE,
  data date NOT NULL,
  itens jsonb NOT NULL DEFAULT '[]'::jsonb,
  aprovado_por uuid DEFAULT public.get_current_usuario_id_safe() REFERENCES public.usuarios(id) ON DELETE SET NULL,
  aprovado_em timestamptz NOT NULL DEFAULT now(),
  UNIQUE (estabelecimento_id, data)
);
CREATE INDEX producao_dias_aprovados_aprovador_idx ON public.producao_dias_aprovados (aprovado_por);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.producao_dias_aprovados TO authenticated;
GRANT ALL ON public.producao_dias_aprovados TO service_role;
ALTER TABLE public.producao_dias_aprovados ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Internos gerenciam producao_dias_aprovados" ON public.producao_dias_aprovados FOR ALL TO authenticated
  USING ((SELECT public.is_usuario_interno((SELECT auth.uid()))) AND estabelecimento_id = (SELECT public.get_auth_user_estabelecimento_id()))
  WITH CHECK ((SELECT public.is_usuario_interno((SELECT auth.uid()))) AND estabelecimento_id = (SELECT public.get_auth_user_estabelecimento_id()));