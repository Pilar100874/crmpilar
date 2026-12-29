CREATE TABLE public.producao_servicos_avulsos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  estabelecimento_id uuid NOT NULL REFERENCES public.estabelecimentos(id) ON DELETE CASCADE,
  nome text NOT NULL,
  setor_id uuid REFERENCES public.producao_setores(id) ON DELETE SET NULL,
  duracao_padrao_minutos integer NOT NULL DEFAULT 60 CHECK (duracao_padrao_minutos > 0 AND duracao_padrao_minutos <= 1440),
  descricao text,
  ativo boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX producao_servicos_avulsos_estab_idx
  ON public.producao_servicos_avulsos (estabelecimento_id, ativo, nome);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.producao_servicos_avulsos TO authenticated;
GRANT ALL ON public.producao_servicos_avulsos TO service_role;

ALTER TABLE public.producao_servicos_avulsos ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Internos gerenciam producao_servicos_avulsos"
  ON public.producao_servicos_avulsos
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

CREATE TABLE public.producao_rotina_atividades (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  estabelecimento_id uuid NOT NULL REFERENCES public.estabelecimentos(id) ON DELETE CASCADE,
  data date NOT NULL,
  funcionario_id uuid NOT NULL REFERENCES public.usuarios(id) ON DELETE CASCADE,
  servico_id uuid REFERENCES public.producao_servicos_avulsos(id) ON DELETE SET NULL,
  titulo text NOT NULL,
  setor_id uuid REFERENCES public.producao_setores(id) ON DELETE SET NULL,
  minutos integer NOT NULL CHECK (minutos > 0 AND minutos <= 1440),
  observacao text,
  criado_por uuid REFERENCES public.usuarios(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX producao_rotina_atividades_estab_data_idx
  ON public.producao_rotina_atividades (estabelecimento_id, data, funcionario_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.producao_rotina_atividades TO authenticated;
GRANT ALL ON public.producao_rotina_atividades TO service_role;

ALTER TABLE public.producao_rotina_atividades ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Internos gerenciam producao_rotina_atividades"
  ON public.producao_rotina_atividades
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