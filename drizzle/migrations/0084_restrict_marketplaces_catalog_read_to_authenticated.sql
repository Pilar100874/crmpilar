DROP POLICY IF EXISTS "Todos podem ver marketplaces" ON public.marketplaces;
CREATE POLICY "Usuários autenticados podem ver marketplaces"
ON public.marketplaces
FOR SELECT
TO authenticated
USING ((SELECT auth.uid()) IS NOT NULL);
