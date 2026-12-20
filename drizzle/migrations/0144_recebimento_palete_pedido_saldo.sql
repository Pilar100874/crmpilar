CREATE OR REPLACE FUNCTION public.orcamento_herdar_recebimento() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
 IF NEW.recebimento_palete IS NULL THEN
  IF NEW.saldo_do_pedido_id IS NOT NULL THEN
   SELECT o.recebimento_palete INTO NEW.recebimento_palete FROM public.orcamentos o WHERE o.id = NEW.saldo_do_pedido_id;
  END IF;
  IF NEW.recebimento_palete IS NULL THEN
   SELECT e.recebimento_palete INTO NEW.recebimento_palete FROM public.empresas e WHERE e.id = NEW.empresa_id;
  END IF;
  NEW.recebimento_palete := coalesce(NEW.recebimento_palete, 'sem_exigencia');
 END IF;
 RETURN NEW;
END; $$;