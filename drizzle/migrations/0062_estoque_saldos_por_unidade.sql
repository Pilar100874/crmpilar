CREATE TABLE IF NOT EXISTS public.estoque_saldos_unidade (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  estabelecimento_id uuid NOT NULL REFERENCES public.estabelecimentos(id) ON DELETE CASCADE,
  produto_id uuid NOT NULL REFERENCES public.produtos(id) ON DELETE CASCADE,
  unidade_id uuid NOT NULL REFERENCES public.unidades(id) ON DELETE CASCADE,
  saldo numeric(14,4) NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT estoque_saldos_unidade_produto_unidade_key UNIQUE (produto_id, unidade_id)
);

CREATE INDEX IF NOT EXISTS idx_estoque_saldos_unidade_estab_prod
  ON public.estoque_saldos_unidade (estabelecimento_id, produto_id);

CREATE INDEX IF NOT EXISTS idx_estoque_saldos_unidade_estab_unid
  ON public.estoque_saldos_unidade (estabelecimento_id, unidade_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.estoque_saldos_unidade TO authenticated;
GRANT ALL ON public.estoque_saldos_unidade TO service_role;

ALTER TABLE public.estoque_saldos_unidade ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Internos gerenciam saldos por unidade" ON public.estoque_saldos_unidade;
CREATE POLICY "Internos gerenciam saldos por unidade"
  ON public.estoque_saldos_unidade
  FOR ALL
  TO authenticated
  USING (
    public.is_usuario_interno(auth.uid())
    AND estabelecimento_id = public.get_auth_user_estabelecimento_id()
  )
  WITH CHECK (
    public.is_usuario_interno(auth.uid())
    AND estabelecimento_id = public.get_auth_user_estabelecimento_id()
  );

CREATE OR REPLACE FUNCTION public.estoque_aplicar_movimento()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_saldo numeric;
  v_delta numeric;
BEGIN
  SELECT COALESCE(estoque_saldo, 0) INTO v_saldo
  FROM public.produtos
  WHERE id = NEW.produto_id AND estabelecimento_id = NEW.estabelecimento_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Produto não pertence a esta empresa';
  END IF;

  v_delta := CASE WHEN NEW.tipo = 'entrada' THEN NEW.quantidade ELSE -NEW.quantidade END;
  NEW.saldo_anterior := v_saldo;
  NEW.saldo_posterior := v_saldo + v_delta;

  UPDATE public.produtos
  SET estoque_saldo = NEW.saldo_posterior, updated_at = now()
  WHERE id = NEW.produto_id;

  IF NEW.unidade_id IS NOT NULL THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.unidades
      WHERE id = NEW.unidade_id AND estabelecimento_id = NEW.estabelecimento_id
    ) THEN
      RAISE EXCEPTION 'Unidade não pertence a esta empresa';
    END IF;

    INSERT INTO public.estoque_saldos_unidade (estabelecimento_id, produto_id, unidade_id, saldo, updated_at)
    VALUES (NEW.estabelecimento_id, NEW.produto_id, NEW.unidade_id, v_delta, now())
    ON CONFLICT (produto_id, unidade_id)
    DO UPDATE SET
      saldo = public.estoque_saldos_unidade.saldo + EXCLUDED.saldo,
      updated_at = now();
  END IF;

  RETURN NEW;
END $function$;