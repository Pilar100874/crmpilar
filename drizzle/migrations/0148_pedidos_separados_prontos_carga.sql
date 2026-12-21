CREATE OR REPLACE FUNCTION public.estoque_motivo_bloqueio_carga(p_orcamento uuid)
RETURNS text LANGUAGE sql STABLE SECURITY INVOKER SET search_path = public AS $$
WITH pedido AS (SELECT id, recebimento_palete FROM public.orcamentos WHERE id=p_orcamento),
paletes AS (SELECT id, fechado_em FROM public.estoque_separacao_paletes WHERE orcamento_id=p_orcamento),
volumes AS (SELECT id, fechado_em FROM public.estoque_separacao_volumes WHERE orcamento_id=p_orcamento),
conteudo AS (
 SELECT i.produto_id, i.quantidade FROM public.estoque_separacao_palete_itens i JOIN paletes p ON p.id=i.palete_id WHERE p.fechado_em IS NOT NULL AND i.produto_id IS NOT NULL
 UNION ALL
 SELECT v.produto_id, v.quantidade FROM public.estoque_separacao_palete_itens i JOIN paletes p ON p.id=i.palete_id JOIN volumes b ON b.id=i.volume_id JOIN public.estoque_separacao_volume_itens v ON v.volume_id=b.id WHERE p.fechado_em IS NOT NULL AND b.fechado_em IS NOT NULL
),
faltas AS (SELECT i.produto_id FROM public.orcamento_itens i WHERE i.orcamento_id=p_orcamento GROUP BY i.produto_id HAVING SUM(i.quantidade)>COALESCE((SELECT SUM(c.quantidade) FROM conteudo c WHERE c.produto_id=i.produto_id),0)+0.000001)
SELECT CASE
 WHEN NOT EXISTS (SELECT 1 FROM pedido) THEN 'Pedido não encontrado ou sem acesso.'
 WHEN NOT EXISTS (SELECT 1 FROM public.estoque_separacoes WHERE orcamento_id=p_orcamento AND status='concluida') OR EXISTS (SELECT 1 FROM public.estoque_separacoes WHERE orcamento_id=p_orcamento AND status<>'concluida') THEN 'Conclua a separação do pedido antes de enviá-lo ao planejamento de carga.'
 WHEN COALESCE((SELECT recebimento_palete FROM pedido),'sem_exigencia')<>'sem_exigencia' AND (
 NOT EXISTS (SELECT 1 FROM paletes)
 OR EXISTS (SELECT 1 FROM paletes p WHERE p.fechado_em IS NULL OR NOT EXISTS (SELECT 1 FROM public.estoque_separacao_palete_itens i WHERE i.palete_id=p.id))
 OR EXISTS (SELECT 1 FROM volumes v WHERE v.fechado_em IS NULL OR NOT EXISTS (SELECT 1 FROM public.estoque_separacao_palete_itens i JOIN paletes p ON p.id=i.palete_id WHERE i.volume_id=v.id AND p.fechado_em IS NOT NULL))
 OR EXISTS (SELECT 1 FROM faltas)
 ) THEN 'Paletização obrigatória: coloque todo o pedido nos paletes e feche todos os paletes antes de liberar para a carga.'
 ELSE NULL END;
$$;
REVOKE ALL ON FUNCTION public.estoque_motivo_bloqueio_carga(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.estoque_motivo_bloqueio_carga(uuid) TO authenticated, service_role;
CREATE VIEW public.pedidos_prontos_carga WITH (security_invoker=true) AS SELECT o.* FROM public.orcamentos o WHERE public.estoque_motivo_bloqueio_carga(o.id) IS NULL;
GRANT SELECT ON public.pedidos_prontos_carga TO authenticated, service_role;
CREATE OR REPLACE FUNCTION public.carga_validar_preparacao_pedidos() RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path=public AS $$
DECLARE v_id uuid; v_motivo text;
BEGIN
 FOR v_id IN SELECT DISTINCT (i->>'pedidoId')::uuid FROM jsonb_array_elements(NEW.itens) i WHERE NULLIF(i->>'pedidoId','') IS NOT NULL LOOP
  IF NOT EXISTS (SELECT 1 FROM public.orcamentos WHERE id=v_id AND estabelecimento_id=NEW.estabelecimento_id) THEN RAISE EXCEPTION 'Pedido não encontrado neste estabelecimento.'; END IF;
  v_motivo:=public.estoque_motivo_bloqueio_carga(v_id);
  IF v_motivo IS NOT NULL THEN RAISE EXCEPTION 'Pedido %: %', left(v_id::text,8),v_motivo; END IF;
 END LOOP;
 RETURN NEW;
END;
$$;
CREATE TRIGGER carga_validar_preparacao_pedidos BEFORE INSERT OR UPDATE OF itens, estabelecimento_id ON public.cv_cargo_plans FOR EACH ROW EXECUTE FUNCTION public.carga_validar_preparacao_pedidos();