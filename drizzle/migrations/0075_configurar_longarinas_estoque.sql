CREATE TABLE public.estoque_longarinas_config (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  estabelecimento_id uuid NOT NULL,
  setor_id uuid NOT NULL,
  rua integer NOT NULL CHECK (rua > 0),
  modulo integer NOT NULL CHECK (modulo > 0),
  nivel integer NOT NULL CHECK (nivel > 0),
  altura_cm integer NOT NULL DEFAULT 0 CHECK (altura_cm BETWEEN 0 AND 1250),
  removida boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (setor_id, estabelecimento_id) REFERENCES public.estoque_setores(id, estabelecimento_id) ON DELETE CASCADE,
  UNIQUE (setor_id, rua, modulo, nivel)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.estoque_longarinas_config TO authenticated;
GRANT ALL ON public.estoque_longarinas_config TO service_role;
ALTER TABLE public.estoque_longarinas_config ENABLE ROW LEVEL SECURITY;
CREATE POLICY estoque_longarinas_config_internos ON public.estoque_longarinas_config
FOR ALL TO authenticated
USING (public.is_usuario_interno(auth.uid()) AND estabelecimento_id = public.get_auth_user_estabelecimento_id())
WITH CHECK (public.is_usuario_interno(auth.uid()) AND estabelecimento_id = public.get_auth_user_estabelecimento_id());