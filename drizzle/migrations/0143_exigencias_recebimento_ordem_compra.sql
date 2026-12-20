ALTER TABLE public.empresas ADD COLUMN recebimento_palete text NOT NULL DEFAULT 'sem_exigencia', ADD COLUMN exige_ordem_compra boolean NOT NULL DEFAULT false;
ALTER TABLE public.orcamentos ADD COLUMN recebimento_palete text;
ALTER TABLE public.empresas ADD CONSTRAINT empresas_recebimento_palete_valido CHECK (recebimento_palete IN ('sem_exigencia','palete','pbr','descartavel'));
ALTER TABLE public.orcamentos ADD CONSTRAINT orcamentos_recebimento_palete_valido CHECK (recebimento_palete IN ('sem_exigencia','palete','pbr','descartavel'));
CREATE OR REPLACE FUNCTION public.orcamento_herdar_recebimento() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
 IF NEW.recebimento_palete IS NULL THEN
  SELECT e.recebimento_palete INTO NEW.recebimento_palete FROM public.empresas e WHERE e.id = NEW.empresa_id;
  NEW.recebimento_palete := coalesce(NEW.recebimento_palete, 'sem_exigencia');
 END IF;
 RETURN NEW;
END; $$;
CREATE TRIGGER b_orcamento_herdar_recebimento BEFORE INSERT OR UPDATE OF recebimento_palete, empresa_id ON public.orcamentos FOR EACH ROW EXECUTE FUNCTION public.orcamento_herdar_recebimento();
CREATE OR REPLACE FUNCTION public.orcamento_exigir_ordem_compra() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
DECLARE v_exige boolean;
BEGIN
 IF NEW.etapa IN ('pedido','a_faturar','finalizado') THEN
  IF TG_OP = 'UPDATE' THEN
   IF NEW.etapa IS NOT DISTINCT FROM OLD.etapa AND NEW.empresa_id IS NOT DISTINCT FROM OLD.empresa_id AND NEW.ordem_compra_cliente IS NOT DISTINCT FROM OLD.ordem_compra_cliente THEN RETURN NEW; END IF;
  END IF;
  SELECT e.exige_ordem_compra INTO v_exige FROM public.empresas e WHERE e.id = NEW.empresa_id;
  IF coalesce(v_exige,false) AND nullif(btrim(NEW.ordem_compra_cliente),'') IS NULL THEN
   RAISE EXCEPTION 'Informe o número da ordem de compra do cliente antes de aprovar ou liberar o pedido.';
  END IF;
 END IF;
 RETURN NEW;
END; $$;
CREATE TRIGGER zz_orcamento_exigir_ordem_compra BEFORE INSERT OR UPDATE ON public.orcamentos FOR EACH ROW EXECUTE FUNCTION public.orcamento_exigir_ordem_compra();