CREATE OR REPLACE FUNCTION public.producao_consumir_ajuste()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE k text; a public.producao_ajustes_itens%ROWTYPE;
BEGIN
 IF NEW.motivo='reposicao_estoque' AND NEW.reposicao_unidade_id IS NOT NULL THEN
 k:='necessidade:'||NEW.produto_id::text||':'||NEW.reposicao_unidade_id::text;
 ELSIF NEW.orcamento_id IS NOT NULL THEN
 k:='necessidade-pedido:'||NEW.orcamento_id::text||':'||NEW.produto_id::text;
 ELSE RETURN NEW; END IF;
 SELECT * INTO a FROM public.producao_ajustes_itens WHERE estabelecimento_id=NEW.estabelecimento_id AND item_id=k FOR UPDATE;
 IF FOUND THEN
 NEW.data_necessaria:=a.data_producao;
 NEW.data_producao_ajustada:=a.data_producao;
 NEW.data_prevista:=a.data_producao;
 IF NEW.motivo='reposicao_estoque' AND a.quantidade IS NOT NULL AND NEW.id IS NOT NULL THEN
  -- The quantity is the supervisor's decision: it follows the order, so the planner does not top it up.
  NEW.quantidade:=a.quantidade;
  UPDATE public.producao_ajustes_itens SET item_id=NEW.id::text, updated_at=now() WHERE estabelecimento_id=NEW.estabelecimento_id AND item_id=k;
 ELSE
  DELETE FROM public.producao_ajustes_itens WHERE estabelecimento_id=NEW.estabelecimento_id AND item_id=k;
 END IF;
 END IF;
 RETURN NEW;
END $function$;