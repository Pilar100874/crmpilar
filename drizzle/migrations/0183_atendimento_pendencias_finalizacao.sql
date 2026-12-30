CREATE TABLE public.atendimento_pendencias_finalizacao (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  estabelecimento_id uuid NOT NULL DEFAULT public.get_auth_user_estabelecimento_id(),
  usuario_id uuid NOT NULL DEFAULT public.get_current_usuario_id() REFERENCES public.usuarios(id) ON DELETE CASCADE,
  customer_id uuid NOT NULL REFERENCES public.customers(id) ON DELETE CASCADE,
  flag_id uuid REFERENCES public.atendimento_flags(id) ON DELETE SET NULL,
  resultado_nome text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT atendimento_pendencias_finalizacao_unica UNIQUE (usuario_id, customer_id)
);

CREATE INDEX atendimento_pendencias_finalizacao_customer_idx ON public.atendimento_pendencias_finalizacao (customer_id);
CREATE INDEX atendimento_pendencias_finalizacao_flag_idx ON public.atendimento_pendencias_finalizacao (flag_id);
CREATE INDEX atendimento_pendencias_finalizacao_estab_idx ON public.atendimento_pendencias_finalizacao (estabelecimento_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.atendimento_pendencias_finalizacao TO authenticated;
GRANT ALL ON public.atendimento_pendencias_finalizacao TO service_role;

ALTER TABLE public.atendimento_pendencias_finalizacao ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Atendente vê as próprias pendências" ON public.atendimento_pendencias_finalizacao
  FOR SELECT TO authenticated
  USING (usuario_id = (SELECT public.get_current_usuario_id()));

CREATE POLICY "Atendente registra as próprias pendências" ON public.atendimento_pendencias_finalizacao
  FOR INSERT TO authenticated
  WITH CHECK (usuario_id = (SELECT public.get_current_usuario_id()) AND estabelecimento_id = (SELECT public.get_auth_user_estabelecimento_id()));

CREATE POLICY "Atendente altera as próprias pendências" ON public.atendimento_pendencias_finalizacao
  FOR UPDATE TO authenticated
  USING (usuario_id = (SELECT public.get_current_usuario_id()))
  WITH CHECK (usuario_id = (SELECT public.get_current_usuario_id()) AND estabelecimento_id = (SELECT public.get_auth_user_estabelecimento_id()));

CREATE POLICY "Atendente remove as próprias pendências" ON public.atendimento_pendencias_finalizacao
  FOR DELETE TO authenticated
  USING (usuario_id = (SELECT public.get_current_usuario_id()));