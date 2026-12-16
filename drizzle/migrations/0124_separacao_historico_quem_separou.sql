CREATE TABLE public.estoque_separacoes_historico (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  estabelecimento_id uuid NOT NULL,
  -- Plain id on purpose: the record must survive and never block the removal of an order.
  orcamento_id uuid NOT NULL,
  vaga_id uuid REFERENCES public.estoque_localizacoes(id) ON DELETE SET NULL,
  situacao text NOT NULL,
  separado_por uuid[] NOT NULL DEFAULT '{}',
  iniciada_por uuid,
  iniciada_em timestamptz,
  concluida_em timestamptz,
  coletas jsonb NOT NULL DEFAULT '[]'::jsonb,
  desfeita_por uuid,
  desfeita_em timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX estoque_separacoes_historico_pedido_idx ON public.estoque_separacoes_historico (estabelecimento_id, orcamento_id, desfeita_em DESC);
CREATE INDEX estoque_separacoes_historico_vaga_idx ON public.estoque_separacoes_historico (vaga_id);

GRANT SELECT ON public.estoque_separacoes_historico TO authenticated;
GRANT ALL ON public.estoque_separacoes_historico TO service_role;
ALTER TABLE public.estoque_separacoes_historico ENABLE ROW LEVEL SECURITY;
CREATE POLICY estoque_separacoes_historico_leitura ON public.estoque_separacoes_historico
  FOR SELECT TO authenticated
  USING ((SELECT public.is_usuario_interno((SELECT auth.uid()))) AND estabelecimento_id = (SELECT public.get_auth_user_estabelecimento_id()));

CREATE OR REPLACE FUNCTION public.estoque_separacao_guardar_historico()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_usuario uuid;
  v_quem uuid[];
  v_coletas jsonb;
BEGIN
  BEGIN
    v_usuario := public.get_current_usuario_id_safe();
  EXCEPTION WHEN OTHERS THEN
    v_usuario := NULL;
  END;
  SELECT COALESCE(array_agg(DISTINCT c.coletado_por) FILTER (WHERE c.coletado_por IS NOT NULL), '{}'),
         COALESCE(jsonb_agg(jsonb_build_object('produto_id', c.produto_id, 'quantidade', c.quantidade, 'origem_id', c.origem_id, 'coletado_por', c.coletado_por, 'coletado_em', c.created_at) ORDER BY c.created_at), '[]'::jsonb)
    INTO v_quem, v_coletas
  FROM public.estoque_separacao_coletas c WHERE c.separacao_id = OLD.id;
  IF cardinality(v_quem) = 0 AND OLD.criado_por IS NOT NULL THEN
    v_quem := ARRAY[OLD.criado_por];
  END IF;
  INSERT INTO public.estoque_separacoes_historico
    (estabelecimento_id, orcamento_id, vaga_id, situacao, separado_por, iniciada_por, iniciada_em, concluida_em, coletas, desfeita_por)
  VALUES (OLD.estabelecimento_id, OLD.orcamento_id, OLD.vaga_id, OLD.status, v_quem, OLD.criado_por, OLD.created_at, OLD.concluida_em, v_coletas, v_usuario);
  RETURN OLD;
END;
$function$;
REVOKE ALL ON FUNCTION public.estoque_separacao_guardar_historico() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER estoque_separacoes_guardar_historico
  BEFORE DELETE ON public.estoque_separacoes
  FOR EACH ROW EXECUTE FUNCTION public.estoque_separacao_guardar_historico();