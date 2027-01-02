CREATE TABLE public.producao_dias_preparados (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  estabelecimento_id uuid NOT NULL REFERENCES public.estabelecimentos(id) ON DELETE CASCADE,
  data date NOT NULL,
  retrato jsonb NOT NULL,
  preparado_por uuid REFERENCES public.usuarios(id) ON DELETE SET NULL,
  preparado_em timestamptz NOT NULL DEFAULT now(),
  UNIQUE (estabelecimento_id, data)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.producao_dias_preparados TO authenticated;
GRANT ALL ON public.producao_dias_preparados TO service_role;

ALTER TABLE public.producao_dias_preparados ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Internos gerenciam producao_dias_preparados"
  ON public.producao_dias_preparados
  FOR ALL
  TO authenticated
  USING (
    (SELECT public.is_usuario_interno((SELECT auth.uid())))
    AND estabelecimento_id = (SELECT public.get_auth_user_estabelecimento_id())
  )
  WITH CHECK (
    (SELECT public.is_usuario_interno((SELECT auth.uid())))
    AND estabelecimento_id = (SELECT public.get_auth_user_estabelecimento_id())
  );

CREATE INDEX idx_producao_dias_preparados_preparado_por ON public.producao_dias_preparados (preparado_por);