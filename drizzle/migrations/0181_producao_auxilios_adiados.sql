CREATE TABLE public.producao_auxilios_adiados (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  estabelecimento_id uuid NOT NULL REFERENCES public.estabelecimentos(id) ON DELETE CASCADE,
  data date NOT NULL,
  ordem_id uuid NOT NULL REFERENCES public.producao_ordens(id) ON DELETE CASCADE,
  maquina_id uuid NOT NULL REFERENCES public.producao_maquinas(id) ON DELETE CASCADE,
  etapa text NOT NULL,
  titulo text NOT NULL CHECK (length(btrim(titulo)) > 0),
  funcionario_id uuid NOT NULL REFERENCES public.usuarios(id) ON DELETE CASCADE,
  data_prevista date NOT NULL,
  minutos integer NOT NULL CHECK (minutos > 0 AND minutos <= 1440),
  observacao text,
  criado_por uuid REFERENCES public.usuarios(id) ON DELETE SET NULL,
  concluido_em timestamptz,
  concluido_por uuid REFERENCES public.usuarios(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (data_prevista >= data),
  UNIQUE (ordem_id, maquina_id, etapa, data)
);

CREATE INDEX producao_auxilios_adiados_estab_data_idx ON public.producao_auxilios_adiados (estabelecimento_id, data);
CREATE INDEX producao_auxilios_adiados_maquina_idx ON public.producao_auxilios_adiados (maquina_id);
CREATE INDEX producao_auxilios_adiados_funcionario_idx ON public.producao_auxilios_adiados (funcionario_id, data_prevista);
CREATE INDEX producao_auxilios_adiados_criado_por_idx ON public.producao_auxilios_adiados (criado_por);
CREATE INDEX producao_auxilios_adiados_concluido_por_idx ON public.producao_auxilios_adiados (concluido_por);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.producao_auxilios_adiados TO authenticated;
GRANT ALL ON public.producao_auxilios_adiados TO service_role;

ALTER TABLE public.producao_auxilios_adiados ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Internos gerenciam producao_auxilios_adiados"
  ON public.producao_auxilios_adiados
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