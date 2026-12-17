CREATE TABLE public.estoque_depositos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  estabelecimento_id uuid NOT NULL REFERENCES public.estabelecimentos(id) ON DELETE CASCADE,
  unidade_id uuid NOT NULL REFERENCES public.unidades(id) ON DELETE CASCADE,
  nome text NOT NULL CHECK (length(btrim(nome)) BETWEEN 1 AND 80),
  ativo boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX estoque_depositos_unidade_idx ON public.estoque_depositos (unidade_id);
CREATE INDEX estoque_depositos_estabelecimento_idx ON public.estoque_depositos (estabelecimento_id);
CREATE UNIQUE INDEX estoque_depositos_nome_unico ON public.estoque_depositos (unidade_id, lower(btrim(nome)));

GRANT SELECT, INSERT, UPDATE, DELETE ON public.estoque_depositos TO authenticated;
GRANT ALL ON public.estoque_depositos TO service_role;
ALTER TABLE public.estoque_depositos ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Internos gerenciam depositos da sua unidade" ON public.estoque_depositos
  FOR ALL TO authenticated
  USING (
    public.is_usuario_interno(auth.uid())
    AND estabelecimento_id = public.get_auth_user_estabelecimento_id()
    AND public.estoque_setor_visivel(unidade_id)
  )
  WITH CHECK (
    public.is_usuario_interno(auth.uid())
    AND estabelecimento_id = public.get_auth_user_estabelecimento_id()
    AND public.estoque_setor_visivel(unidade_id)
    AND EXISTS (SELECT 1 FROM public.unidades u WHERE u.id = unidade_id AND u.estabelecimento_id = estoque_depositos.estabelecimento_id)
  );

ALTER TABLE public.estoque_setores
  ADD COLUMN deposito_id uuid REFERENCES public.estoque_depositos(id) ON DELETE SET NULL;
CREATE INDEX estoque_setores_deposito_idx ON public.estoque_setores (deposito_id);

CREATE OR REPLACE FUNCTION public.estoque_setor_validar_deposito()
RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public' AS $$
DECLARE v_unidade uuid;
BEGIN
  IF NEW.deposito_id IS NULL THEN RETURN NEW; END IF;
  SELECT d.unidade_id INTO v_unidade FROM public.estoque_depositos d WHERE d.id = NEW.deposito_id;
  IF v_unidade IS DISTINCT FROM NEW.unidade_id THEN
    -- Sector moved to another unit: the old deposit no longer applies.
    IF TG_OP = 'UPDATE' AND NEW.deposito_id IS NOT DISTINCT FROM OLD.deposito_id THEN
      NEW.deposito_id := NULL;
    ELSE
      RAISE EXCEPTION 'O depósito escolhido não pertence à unidade deste setor';
    END IF;
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER zz_estoque_setor_validar_deposito
  BEFORE INSERT OR UPDATE ON public.estoque_setores
  FOR EACH ROW EXECUTE FUNCTION public.estoque_setor_validar_deposito();

CREATE OR REPLACE FUNCTION public.selecionar_minha_unidade(p_unidade uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_id uuid; v_estab uuid;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Não autenticado'; END IF;
  SELECT u.id, u.estabelecimento_id INTO v_id, v_estab FROM public.usuarios u WHERE u.auth_user_id = auth.uid() LIMIT 1;
  IF v_id IS NULL THEN RAISE EXCEPTION 'Seu usuário não tem cadastro interno para escolher a unidade'; END IF;
  IF NOT public.estoque_ve_todos_setores() THEN RAISE EXCEPTION 'Somente administradores podem trocar de unidade'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.unidades un WHERE un.id = p_unidade AND un.estabelecimento_id = v_estab) THEN
    RAISE EXCEPTION 'Esta unidade não pertence à sua empresa';
  END IF;
  UPDATE public.usuarios SET unidade_id = p_unidade WHERE id = v_id;
  RETURN p_unidade;
END $$;
REVOKE ALL ON FUNCTION public.selecionar_minha_unidade(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.selecionar_minha_unidade(uuid) TO authenticated;