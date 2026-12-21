ALTER TABLE public.empresas ADD COLUMN IF NOT EXISTS etiqueta_despacho jsonb;

CREATE TABLE public.empresa_regras_envio (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  estabelecimento_id uuid NOT NULL REFERENCES public.estabelecimentos(id) ON DELETE CASCADE,
  empresa_id uuid NOT NULL REFERENCES public.empresas(id) ON DELETE CASCADE,
  produto_id uuid NOT NULL REFERENCES public.produtos(id) ON DELETE CASCADE,
  forma text NOT NULL CHECK (forma IN ('palete','caixa')),
  por_camada integer CHECK (por_camada > 0),
  camadas integer CHECK (camadas > 0),
  quantidade_por_caixa numeric CHECK (quantidade_por_caixa > 0),
  codigo_no_cliente text,
  orientacao text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (empresa_id, produto_id)
);
CREATE INDEX empresa_regras_envio_estabelecimento_idx ON public.empresa_regras_envio (estabelecimento_id);
CREATE INDEX empresa_regras_envio_produto_idx ON public.empresa_regras_envio (produto_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.empresa_regras_envio TO authenticated;
GRANT ALL ON public.empresa_regras_envio TO service_role;
ALTER TABLE public.empresa_regras_envio ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Internos gerenciam empresa_regras_envio" ON public.empresa_regras_envio FOR ALL TO authenticated
  USING ((SELECT public.is_usuario_interno((SELECT auth.uid()))) AND estabelecimento_id = (SELECT public.get_auth_user_estabelecimento_id()))
  WITH CHECK ((SELECT public.is_usuario_interno((SELECT auth.uid()))) AND estabelecimento_id = (SELECT public.get_auth_user_estabelecimento_id()));

CREATE OR REPLACE FUNCTION public.empresa_regras_envio_validar() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.empresas e WHERE e.id = NEW.empresa_id AND e.estabelecimento_id = NEW.estabelecimento_id)
     OR NOT EXISTS (SELECT 1 FROM public.produtos p WHERE p.id = NEW.produto_id AND p.estabelecimento_id = NEW.estabelecimento_id) THEN
    RAISE EXCEPTION 'O cliente e o produto da regra precisam ser da mesma empresa.';
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END $$;
CREATE TRIGGER empresa_regras_envio_validar BEFORE INSERT OR UPDATE ON public.empresa_regras_envio FOR EACH ROW EXECUTE FUNCTION public.empresa_regras_envio_validar();