CREATE OR REPLACE FUNCTION public.validar_materias_unicas_ficha()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.ficha_producao IS NULL THEN RETURN NEW; END IF;
  IF jsonb_typeof(NEW.ficha_producao->'materiais') IS DISTINCT FROM 'array' THEN RETURN NEW; END IF;
  IF EXISTS (
    SELECT o->>'produto_id'
    FROM jsonb_array_elements(NEW.ficha_producao->'materiais') g
    CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(g->'opcoes') = 'array' THEN g->'opcoes' ELSE '[]'::jsonb END) o
    WHERE COALESCE(o->>'produto_id', '') <> ''
    GROUP BY o->>'produto_id' HAVING count(*) > 1
  ) THEN
    RAISE EXCEPTION 'Não repita a mesma matéria-prima na ficha de produção, inclusive nos substitutos';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER validar_materias_unicas_ficha
BEFORE INSERT OR UPDATE OF ficha_producao ON public.produtos
FOR EACH ROW EXECUTE FUNCTION public.validar_materias_unicas_ficha();