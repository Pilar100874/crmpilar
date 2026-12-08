CREATE OR REPLACE FUNCTION public.estoque_mover_itens(p_origem uuid, p_destino uuid, p_itens jsonb)
RETURNS integer
LANGUAGE plpgsql
SET search_path TO 'public'
AS $function$
DECLARE
  v_item jsonb;
  v_movidos integer := 0;
BEGIN
  IF p_itens IS NULL OR jsonb_typeof(p_itens) <> 'array' OR jsonb_array_length(p_itens) = 0 THEN
    RAISE EXCEPTION 'Selecione ao menos um produto para mover';
  END IF;
  IF (SELECT count(DISTINCT i->>'produto') FROM jsonb_array_elements(p_itens) i) <> jsonb_array_length(p_itens) THEN
    RAISE EXCEPTION 'O mesmo produto foi informado mais de uma vez';
  END IF;
  -- One transaction: a refusal on any product undoes the ones already moved.
  FOR v_item IN SELECT * FROM jsonb_array_elements(p_itens) LOOP
    IF v_item->>'produto' IS NULL THEN
      RAISE EXCEPTION 'Produto não informado';
    END IF;
    v_movidos := v_movidos + public.estoque_mover_produtos(
      p_origem, p_destino, (v_item->>'produto')::uuid, NULLIF(v_item->>'quantidade', '')::numeric);
  END LOOP;
  RETURN v_movidos;
END;
$function$;

REVOKE ALL ON FUNCTION public.estoque_mover_itens(uuid, uuid, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.estoque_mover_itens(uuid, uuid, jsonb) TO authenticated, service_role;