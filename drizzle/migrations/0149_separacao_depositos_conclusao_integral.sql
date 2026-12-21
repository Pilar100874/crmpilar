CREATE VIEW public.pedidos_itens_depositos WITH (security_invoker=true) AS
SELECT DISTINCT i.orcamento_id, i.produto_id, l.setor_id FROM public.orcamento_itens i JOIN public.estoque_produto_localizacoes e ON e.produto_id=i.produto_id JOIN public.estoque_localizacoes l ON l.id=e.localizacao_id JOIN public.orcamentos o ON o.id=i.orcamento_id AND o.estabelecimento_id=e.estabelecimento_id WHERE e.quantidade>0 AND NOT (NOT l.temporaria AND l.posicao BETWEEN 2001 AND 2200)
UNION SELECT s.orcamento_id,c.produto_id,l.setor_id FROM public.estoque_separacoes s JOIN public.estoque_separacao_coletas c ON c.separacao_id=s.id JOIN public.estoque_localizacoes l ON l.id=c.origem_id;
GRANT SELECT ON public.pedidos_itens_depositos TO authenticated, service_role;
CREATE VIEW public.pedidos_separacao_completa WITH (security_invoker=true) AS
SELECT o.id FROM public.orcamentos o WHERE EXISTS (SELECT 1 FROM public.estoque_separacoes s WHERE s.orcamento_id=o.id AND s.status='concluida') AND NOT EXISTS (SELECT 1 FROM public.estoque_separacoes s WHERE s.orcamento_id=o.id AND s.status<>'concluida') AND EXISTS (SELECT 1 FROM public.orcamento_itens i WHERE i.orcamento_id=o.id AND i.quantidade>0) AND NOT EXISTS (SELECT 1 FROM public.orcamento_itens i WHERE i.orcamento_id=o.id GROUP BY i.produto_id HAVING SUM(i.quantidade)>COALESCE((SELECT SUM(c.quantidade) FROM public.estoque_separacao_coletas c JOIN public.estoque_separacoes s ON s.id=c.separacao_id WHERE s.orcamento_id=o.id AND c.produto_id=i.produto_id),0)+0.000001);
GRANT SELECT ON public.pedidos_separacao_completa TO authenticated,service_role;
CREATE FUNCTION public.estoque_exigir_separacao_integral() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE v_pedido uuid;
BEGIN
IF TG_TABLE_NAME='estoque_separacoes' THEN
 IF NEW.status<>'concluida' THEN RETURN NEW; END IF;
 v_pedido:=NEW.orcamento_id;
ELSE
 v_pedido:=NEW.orcamento_id;
 IF NOT EXISTS(SELECT 1 FROM public.estoque_separacoes WHERE orcamento_id=v_pedido AND status='concluida') OR EXISTS(SELECT 1 FROM public.estoque_separacoes WHERE orcamento_id=v_pedido AND status<>'concluida') THEN RAISE EXCEPTION 'Conclua a separação de todos os itens, em todos os depósitos, antes de embalar ou paletizar.'; END IF;
END IF;
IF NOT EXISTS(SELECT 1 FROM public.orcamento_itens WHERE orcamento_id=v_pedido AND quantidade>0) OR EXISTS(SELECT 1 FROM public.orcamento_itens i WHERE i.orcamento_id=v_pedido GROUP BY i.produto_id HAVING SUM(i.quantidade)>COALESCE((SELECT SUM(c.quantidade) FROM public.estoque_separacao_coletas c JOIN public.estoque_separacoes s ON s.id=c.separacao_id WHERE s.orcamento_id=v_pedido AND c.produto_id=i.produto_id),0)+0.000001) THEN RAISE EXCEPTION 'Ainda há itens pendentes no pedido. Separe todos os itens de todos os depósitos antes de concluir.'; END IF;
RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.estoque_exigir_separacao_integral() FROM PUBLIC;
CREATE TRIGGER estoque_exigir_separacao_integral BEFORE INSERT OR UPDATE ON public.estoque_separacoes FOR EACH ROW EXECUTE FUNCTION public.estoque_exigir_separacao_integral();
CREATE TRIGGER estoque_exigir_separacao_integral BEFORE INSERT OR UPDATE ON public.estoque_separacao_volumes FOR EACH ROW EXECUTE FUNCTION public.estoque_exigir_separacao_integral();
CREATE TRIGGER estoque_exigir_separacao_integral BEFORE INSERT OR UPDATE ON public.estoque_separacao_paletes FOR EACH ROW EXECUTE FUNCTION public.estoque_exigir_separacao_integral();
DO $$ DECLARE v text; BEGIN SELECT pg_get_functiondef('public.estoque_motivo_bloqueio_carga(uuid)'::regprocedure) INTO v; v:=replace(v,'WHEN COALESCE((SELECT recebimento_palete FROM pedido)', 'WHEN NOT EXISTS (SELECT 1 FROM public.pedidos_separacao_completa WHERE id=p_orcamento) THEN ''Separe todos os itens de todos os depósitos antes de liberar o pedido.'' WHEN COALESCE((SELECT recebimento_palete FROM pedido)'); EXECUTE v; END $$;