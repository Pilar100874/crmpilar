DROP POLICY IF EXISTS "Usuários autenticados podem ver marketplaces" ON public.marketplaces;
CREATE POLICY "Usuários do sistema podem ver marketplaces"
ON public.marketplaces FOR SELECT TO authenticated
USING (
  EXISTS (SELECT 1 FROM public.usuarios u WHERE u.auth_user_id = (SELECT auth.uid()) AND u.ativo IS NOT FALSE)
  OR EXISTS (SELECT 1 FROM public.administradores a WHERE a.id = (SELECT auth.uid()))
);