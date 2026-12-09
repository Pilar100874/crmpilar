CREATE TABLE public.veiculos_formulas_frete (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  estabelecimento_id uuid NOT NULL REFERENCES public.estabelecimentos(id) ON DELETE CASCADE,
  nome text NOT NULL CHECK (length(btrim(nome)) > 0),
  tokens jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX veiculos_formulas_frete_nome_unico
  ON public.veiculos_formulas_frete (estabelecimento_id, lower(btrim(nome)));

GRANT SELECT, INSERT, UPDATE, DELETE ON public.veiculos_formulas_frete TO authenticated;
GRANT ALL ON public.veiculos_formulas_frete TO service_role;

ALTER TABLE public.veiculos_formulas_frete ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Usuarios veem formulas de frete do estabelecimento"
  ON public.veiculos_formulas_frete FOR SELECT TO authenticated
  USING (estabelecimento_id IN (SELECT u.estabelecimento_id FROM public.usuarios u WHERE u.auth_user_id = auth.uid())
    OR EXISTS (SELECT 1 FROM public.administradores a WHERE a.id = auth.uid()));

CREATE POLICY "Usuarios criam formulas de frete do estabelecimento"
  ON public.veiculos_formulas_frete FOR INSERT TO authenticated
  WITH CHECK (estabelecimento_id IN (SELECT u.estabelecimento_id FROM public.usuarios u WHERE u.auth_user_id = auth.uid())
    OR EXISTS (SELECT 1 FROM public.administradores a WHERE a.id = auth.uid()));

CREATE POLICY "Usuarios alteram formulas de frete do estabelecimento"
  ON public.veiculos_formulas_frete FOR UPDATE TO authenticated
  USING (estabelecimento_id IN (SELECT u.estabelecimento_id FROM public.usuarios u WHERE u.auth_user_id = auth.uid())
    OR EXISTS (SELECT 1 FROM public.administradores a WHERE a.id = auth.uid()))
  WITH CHECK (estabelecimento_id IN (SELECT u.estabelecimento_id FROM public.usuarios u WHERE u.auth_user_id = auth.uid())
    OR EXISTS (SELECT 1 FROM public.administradores a WHERE a.id = auth.uid()));

CREATE POLICY "Usuarios excluem formulas de frete do estabelecimento"
  ON public.veiculos_formulas_frete FOR DELETE TO authenticated
  USING (estabelecimento_id IN (SELECT u.estabelecimento_id FROM public.usuarios u WHERE u.auth_user_id = auth.uid())
    OR EXISTS (SELECT 1 FROM public.administradores a WHERE a.id = auth.uid()));