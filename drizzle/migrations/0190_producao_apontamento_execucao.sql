ALTER TABLE public.producao_apontamentos ADD COLUMN execucao jsonb;
ALTER TABLE public.producao_limpezas ADD COLUMN apontamento_id uuid REFERENCES public.producao_apontamentos(id) ON DELETE CASCADE;
CREATE UNIQUE INDEX producao_limpezas_apontamento_idx ON public.producao_limpezas(apontamento_id) WHERE apontamento_id IS NOT NULL;
COMMENT ON COLUMN public.producao_apontamentos.execucao IS 'Consumos previstos/realizados e limpeza confirmados no lançamento; não movimenta estoque.';
CREATE OR REPLACE FUNCTION public.producao_validar_execucao_apontamento() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
DECLARE c jsonb; p uuid;
BEGIN
 IF NEW.execucao IS NULL THEN RETURN NEW; END IF;
 IF jsonb_typeof(NEW.execucao) <> 'object' OR jsonb_typeof(NEW.execucao->'consumos') IS DISTINCT FROM 'array' OR COALESCE(NEW.execucao->>'limpeza','') NOT IN ('feita','nao_feita','nao_aplica') THEN RAISE EXCEPTION 'Confira o consumo e a situação da limpeza'; END IF;
 IF COALESCE(NEW.minutos_trabalhados,0) <= 0 THEN RAISE EXCEPTION 'Informe as horas trabalhadas'; END IF;
 IF COALESCE(cardinality(NEW.operadores),0) = 0 THEN RAISE EXCEPTION 'Confirme quem trabalhou'; END IF;
 IF EXISTS (SELECT 1 FROM unnest(NEW.operadores) pessoa WHERE NOT EXISTS (SELECT 1 FROM public.usuarios u WHERE u.id=pessoa AND u.estabelecimento_id=NEW.estabelecimento_id)) THEN RAISE EXCEPTION 'A equipe não pertence a esta empresa'; END IF;
 FOR c IN SELECT value FROM jsonb_array_elements(NEW.execucao->'consumos') LOOP
   p := (c->>'produto_id')::uuid;
   IF p IS NULL OR NOT EXISTS(SELECT 1 FROM public.produtos WHERE id=p AND estabelecimento_id=NEW.estabelecimento_id) THEN RAISE EXCEPTION 'A matéria-prima não pertence a esta empresa'; END IF;
   IF jsonb_typeof(c->'previsto') IS DISTINCT FROM 'number' OR jsonb_typeof(c->'consumido') IS DISTINCT FROM 'number' OR jsonb_typeof(c->'perda') IS DISTINCT FROM 'number' OR (c->>'previsto')::numeric < 0 OR (c->>'consumido')::numeric < 0 OR (c->>'perda')::numeric < 0 THEN RAISE EXCEPTION 'Confira as quantidades de consumo e perda'; END IF;
 END LOOP;
 RETURN NEW;
END $$;
CREATE TRIGGER producao_apontamentos_execucao_validar BEFORE INSERT OR UPDATE ON public.producao_apontamentos FOR EACH ROW EXECUTE FUNCTION public.producao_validar_execucao_apontamento();
CREATE OR REPLACE FUNCTION public.producao_limpeza_do_apontamento() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
 IF NEW.execucao->>'limpeza' = 'feita' THEN
   INSERT INTO public.producao_limpezas(estabelecimento_id,maquina_id,ordem_id,data,minutos_previstos,registrado_por,apontamento_id)
   SELECT NEW.estabelecimento_id,NEW.maquina_id,NEW.ordem_id,NEW.data,COALESCE(m.limpeza_minutos,0),NEW.registrado_por,NEW.id FROM public.producao_maquinas m WHERE m.id=NEW.maquina_id;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER producao_apontamentos_limpeza AFTER INSERT ON public.producao_apontamentos FOR EACH ROW EXECUTE FUNCTION public.producao_limpeza_do_apontamento();