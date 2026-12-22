CREATE OR REPLACE FUNCTION public.validar_regras_materiais_maquina() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
DECLARE etapa jsonb; maquina jsonb; regra jsonb;
BEGIN
 IF NEW.ficha_producao IS NULL THEN RETURN NEW; END IF;
 FOR etapa IN SELECT value FROM jsonb_array_elements(NEW.ficha_producao->'etapas') LOOP
  FOR maquina IN SELECT value FROM jsonb_array_elements(etapa->'opcoes') LOOP
   FOR regra IN SELECT value FROM jsonb_array_elements(COALESCE(maquina->'regras_materiais','[]'::jsonb)) LOOP
    IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(NEW.ficha_producao->'materiais') g CROSS JOIN LATERAL jsonb_array_elements(g->'opcoes') o WHERE o->>'id'=regra->>'material_opcao_id') THEN RAISE EXCEPTION 'A regra da máquina deve usar uma matéria-prima da ficha'; END IF;
    IF jsonb_typeof(regra->'permitida') IS DISTINCT FROM 'boolean' THEN RAISE EXCEPTION 'Informe se a máquina aceita a matéria-prima'; END IF;
    IF regra ? 'capacidade_minuto' AND regra->'capacidade_minuto' <> 'null'::jsonb AND (jsonb_typeof(regra->'capacidade_minuto') <> 'number' OR (regra->>'capacidade_minuto')::numeric <= 0) THEN RAISE EXCEPTION 'O rendimento por matéria-prima deve ser maior que zero'; END IF;
   END LOOP;
   IF EXISTS(SELECT r->>'material_opcao_id' FROM jsonb_array_elements(COALESCE(maquina->'regras_materiais','[]'::jsonb)) r GROUP BY r->>'material_opcao_id' HAVING count(*)>1) THEN RAISE EXCEPTION 'Não repita regras para a mesma matéria-prima na máquina'; END IF;
  END LOOP;
 END LOOP;
 RETURN NEW;
END $$;
CREATE TRIGGER produtos_validar_regras_materiais_maquina BEFORE INSERT OR UPDATE OF ficha_producao ON public.produtos FOR EACH ROW EXECUTE FUNCTION public.validar_regras_materiais_maquina();